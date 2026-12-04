use std::io::Cursor;

use app::actions;
use app::jobs::ExportInvoices;
use app::models::{Export, ExportFormat, ExportStatus, Invoice, OWNER, StatusFilter, Tenant, User};
use app::pdf::PdfTemplate;
use app::services::tenant_databases::TenantDatabases;
use app::testing::{final_invoice, in_tenant, member, member_of_new_tenant, page_count, proforma};
use laravel::model::create;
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
            laravel::model::update!(invoice {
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

    let archive = zip::ZipArchive::new(Cursor::new(storage::get(&path).await?.to_vec()))?;
    let mut names = archive
        .file_names()
        .map(|name| name.map(|name| name.into_owned()))
        .collect::<Result<Vec<_>, _>>()?;
    names.sort();
    assert_eq!(names, ["INV-0001.pdf", "INV-0002.pdf", "PRO-0003.pdf"]);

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
async fn an_export_without_matching_invoices_fails(app: Application) -> laravel::Result<()> {
    let _disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 1_000).await?;
    let mut export = pending_export(&tenant, &owner, invoice.customer_id, ExportFormat::Pdf).await?;
    in_tenant(&tenant, || {
        laravel::model::update!(export {
            status_filter: StatusFilter::Paid
        })
    })
    .await?;

    app.job(ExportInvoices {
        tenant_id: tenant.id,
        export_id: export.id,
    })
    .await
    .assert_failed();

    let export = fresh(&tenant, &export).await?;
    assert_eq!(export.status, ExportStatus::Failed);
    assert!(export.error.is_some());
    assert_eq!(export.path, None);

    Ok(())
}

#[laravel::test]
async fn pruning_deletes_expired_exports_and_their_files(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 1_000).await?;
    let old = pending_export(&tenant, &owner, invoice.customer_id, ExportFormat::Pdf).await?;
    app.job(ExportInvoices {
        tenant_id: tenant.id,
        export_id: old.id,
    })
    .await
    .assert_succeeded();
    let old_path = fresh(&tenant, &old).await?.path.unwrap();

    app.travel(25.hours());
    let recent = pending_export(&tenant, &owner, invoice.customer_id, ExportFormat::Pdf).await?;

    let databases = app.resolve::<TenantDatabases>().await;
    actions::exports::prune(&databases).await?;

    disk.assert_missing(&old_path).await;
    let remaining: Vec<u64> = in_tenant(&tenant, || Export::query().get())
        .await?
        .into_iter()
        .map(|export| export.id)
        .collect();
    assert_eq!(remaining, [recent.id]);

    Ok(())
}
