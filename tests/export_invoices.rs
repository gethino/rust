use std::io::Cursor;

use app::actions;
use app::jobs::ExportInvoices;
use app::models::{Export, ExportFormat, ExportStatus, Invoice, OWNER, StatusFilter, Tenant, User};
use app::pdf::PdfTemplate;
use app::services::tenant_databases::TenantDatabases;
use app::testing::{final_invoice, in_tenant, member, member_of_new_tenant, page_count, proforma};
use laravel::model::{create, update};
use laravel::storage;
use laravel::testing::prelude::*;

/// Three invoices for one customer: two final, one proforma.
async fn invoices(tenant: &Tenant, user: &User) -> laravel::Result<Vec<Invoice>> {
    let first = final_invoice(tenant, user, 1_000).await?;
    let member = member(tenant, user).await?;
    let mut invoices = vec![first.clone()];

    for finalize in [true, false] {
        let other = proforma(tenant, user, 2_000).await?;
        let moved = in_tenant(tenant, || async {
            let mut invoice = Invoice::find_or_fail(other.id).await?;
            update!(invoice {
                customer_id: first.customer_id
            })
            .await?;
            if finalize {
                actions::invoices::finalize(&member, &invoice).await
            } else {
                Ok(invoice)
            }
        })
        .await?;
        invoices.push(moved);
    }

    Ok(invoices)
}

async fn pending_export(
    tenant: &Tenant,
    user: &User,
    customer_id: u64,
    format: ExportFormat,
) -> laravel::Result<Export> {
    in_tenant(tenant, || {
        create!(Export {
            user_id: user.id,
            customer_id,
            format,
            template: PdfTemplate::Classic,
            status_filter: StatusFilter::All,
            expires_at: laravel::now() + 24.hours(),
        })
    })
    .await
}

/// The file names in a stored ZIP, sorted.
async fn zip_names(path: &str) -> laravel::Result<Vec<String>> {
    let archive = zip::ZipArchive::new(Cursor::new(storage::get(path).await?.to_vec()))?;
    let mut names = archive
        .file_names()
        .map(|name| name.map(|name| name.into_owned()))
        .collect::<Result<Vec<_>, _>>()?;
    names.sort();

    Ok(names)
}

async fn fresh(tenant: &Tenant, export: &Export) -> laravel::Result<Export> {
    in_tenant(tenant, || Export::find_or_fail(export.id)).await
}

#[laravel::test]
async fn a_zip_export_holds_one_pdf_per_invoice_named_by_number(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoices = invoices(&tenant, &owner).await?;
    let export = pending_export(&tenant, &owner, invoices[0].customer_id, ExportFormat::Zip).await?;

    app.job(ExportInvoices {
        tenant_id: tenant.id,
        export_id: export.id,
    })
    .await
    .assert_succeeded();

    let export = fresh(&tenant, &export).await?;
    let path = format!("exports/{}/{}.zip", tenant.id, export.id);
    assert_eq!(export.status, ExportStatus::Ready);
    assert_eq!(export.invoice_count, 3);
    assert_eq!(export.path.as_deref(), Some(path.as_str()));
    disk.assert_exists(&path).await;

    assert_eq!(
        zip_names(&path).await?,
        ["INV-0001.pdf", "INV-0002.pdf", "PRO-0003.pdf"]
    );

    Ok(())
}

#[laravel::test]
async fn a_pdf_export_merges_every_invoice_into_one_document(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoices = invoices(&tenant, &owner).await?;
    let export = pending_export(&tenant, &owner, invoices[0].customer_id, ExportFormat::Pdf).await?;

    app.job(ExportInvoices {
        tenant_id: tenant.id,
        export_id: export.id,
    })
    .await
    .assert_succeeded();

    let export = fresh(&tenant, &export).await?;
    assert_eq!(export.status, ExportStatus::Ready);
    let pdf = storage::get(export.path.as_deref().unwrap()).await?;
    assert!(pdf.starts_with(b"%PDF"));
    assert_eq!(page_count(&pdf), 3);

    Ok(())
}

#[laravel::test]
async fn a_zip_export_keeps_invoices_that_share_a_number(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    update!(tenant {
        proforma_prefix: "ACME".to_owned(),
        invoice_prefix: "ACME".to_owned(),
    })
    .await?;
    let first = proforma(&tenant, &owner, 1_000).await?;
    let second = proforma(&tenant, &owner, 2_000).await?;
    let member = member(&tenant, &owner).await?;
    let finalized = in_tenant(&tenant, || async {
        let mut invoice = Invoice::find_or_fail(second.id).await?;
        update!(invoice {
            customer_id: first.customer_id
        })
        .await?;
        actions::invoices::finalize(&member, &invoice).await
    })
    .await?;
    assert_eq!(first.number(), finalized.number());
    let export = pending_export(&tenant, &owner, first.customer_id, ExportFormat::Zip).await?;

    app.job(ExportInvoices {
        tenant_id: tenant.id,
        export_id: export.id,
    })
    .await
    .assert_succeeded();

    let path = fresh(&tenant, &export).await?.path.unwrap();
    assert_eq!(
        zip_names(&path).await?,
        [format!("ACME-0001-{}.pdf", finalized.id), "ACME-0001.pdf".to_owned()]
    );

    Ok(())
}

#[laravel::test]
async fn an_export_whose_job_fails_for_good_is_marked_failed(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 1_000).await?;
    let mut export = pending_export(&tenant, &owner, invoice.customer_id, ExportFormat::Pdf).await?;
    in_tenant(&tenant, || {
        update!(export {
            status_filter: StatusFilter::Paid
        })
    })
    .await?;
    let job = || ExportInvoices {
        tenant_id: tenant.id,
        export_id: export.id,
    };

    app.job(job()).await.assert_failed();
    assert_eq!(fresh(&tenant, &export).await?.status, ExportStatus::Pending);

    // The worker's last step for a job out of tries, whether `handle` errored, timed out or its worker was lost.
    let databases = app.resolve::<TenantDatabases>().await;
    job()
        .failed(&laravel::Error::msg("the job timed out"), databases)
        .await?;

    let export = fresh(&tenant, &export).await?;
    assert_eq!(export.status, ExportStatus::Failed);
    assert_eq!(export.error.as_deref(), Some("the job timed out"));
    assert_eq!(export.path, None);

    Ok(())
}

#[laravel::test]
async fn a_late_failure_leaves_a_ready_export_alone(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 1_000).await?;
    let export = pending_export(&tenant, &owner, invoice.customer_id, ExportFormat::Pdf).await?;
    let job = || ExportInvoices {
        tenant_id: tenant.id,
        export_id: export.id,
    };
    app.job(job()).await.assert_succeeded();

    let databases = app.resolve::<TenantDatabases>().await;
    job().failed(&laravel::Error::msg("lost"), databases).await?;

    assert_eq!(fresh(&tenant, &export).await?.status, ExportStatus::Ready);

    Ok(())
}

/// An export of the tenant's first customer built through the job, so it has a file; or left failed, without one.
async fn built_export(app: &Application, tenant: &Tenant, user: &User, ready: bool) -> laravel::Result<Export> {
    let invoice = final_invoice(tenant, user, 1_000).await?;
    let mut export = pending_export(tenant, user, invoice.customer_id, ExportFormat::Pdf).await?;
    if ready {
        app.job(ExportInvoices {
            tenant_id: tenant.id,
            export_id: export.id,
        })
        .await
        .assert_succeeded();
    } else {
        in_tenant(tenant, || {
            update!(export {
                status: ExportStatus::Failed
            })
        })
        .await?;
    }

    fresh(tenant, &export).await
}

async fn export_ids(tenant: &Tenant) -> laravel::Result<Vec<u64>> {
    let exports = in_tenant(tenant, || Export::query().order_by(Export::id).get()).await?;

    Ok(exports.into_iter().map(|export| export.id).collect())
}

#[laravel::test]
async fn pruning_deletes_every_tenants_expired_exports_and_keeps_the_rest(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    // Its database can't be opened, so pruning it fails; tenants after it are still pruned.
    create!(Tenant::factory() {
        db_path: "/dev/null/broken.sqlite".to_owned()
    })
    .await?;
    let (first, first_owner) = member_of_new_tenant(OWNER).await?;
    let (second, second_owner) = member_of_new_tenant(OWNER).await?;
    let expired = [
        built_export(&app, &first, &first_owner, true).await?,
        built_export(&app, &second, &second_owner, true).await?,
    ];
    let expired_failed = built_export(&app, &second, &second_owner, false).await?;
    assert_eq!(expired_failed.path, None);

    app.travel(25.hours());
    let recent = built_export(&app, &second, &second_owner, true).await?;

    let databases = app.resolve::<TenantDatabases>().await;
    assert!(actions::exports::prune(&databases).await.is_err());

    for export in &expired {
        disk.assert_missing(export.path.as_deref().unwrap()).await;
    }
    disk.assert_exists(recent.path.as_deref().unwrap()).await;
    assert_eq!(export_ids(&first).await?, Vec::<u64>::new());
    assert_eq!(export_ids(&second).await?, [recent.id]);

    Ok(())
}
