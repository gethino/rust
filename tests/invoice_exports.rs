use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use app::actions::invoices::{self as actions, Draft, Line};
use app::http::handlers::invoice_exports::MAX_INVOICES;
use app::jobs::ExportInvoices;
use app::models::{
    Customer, Export, ExportFormat, ExportStatus, Invoice, InvoiceStatus, OWNER, Permission, StatusFilter, Tenant, User,
};
use app::pdf::PdfTemplate;
use app::support::dates;
use app::testing::{final_invoice, in_tenant, join, member, member_of_new_tenant, member_with};
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use laravel::{db, queue, storage};

async fn customer_named(tenant: &Tenant, name: &str) -> laravel::Result<Customer> {
    in_tenant(tenant, || create!(Customer::factory() { name })).await
}

/// A proforma for `customer`, finalized when `finalize` is set.
async fn invoice_for(tenant: &Tenant, user: &User, customer: &Customer, finalize: bool) -> laravel::Result<Invoice> {
    let member = member(tenant, user).await?;

    in_tenant(tenant, || async {
        let draft = Draft {
            customer_id: customer.id,
            issue_date: dates::today(),
            due_date: None,
            discount: 0,
            notes: None,
            project_id: None,
            lines: vec![Line {
                product_id: None,
                description: "Tiles".to_owned(),
                unit_id: 6,
                quantity: 2_000,
                unit_price: 10_000,
            }],
        };
        let invoice = actions::create(&member, draft).await?;

        if finalize {
            actions::finalize(&member, &invoice).await
        } else {
            Ok(invoice)
        }
    })
    .await
}

async fn latest_export(tenant: &Tenant) -> laravel::Result<Export> {
    in_tenant(tenant, || Export::query().order_by(Export::id.desc()).first_or_fail()).await
}

#[laravel::test]
async fn exporting_queues_a_pending_export_of_the_filtered_invoices(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = customer_named(&tenant, "Ali Salem").await?;
    invoice_for(&tenant, &owner, &customer, true).await?;
    let queue = queue::fake();

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "pdf", "status": "final", "template": "receipt" }))
        .await
        .assert_redirect();

    let export = latest_export(&tenant).await?;
    assert_eq!(export.user_id, owner.id);
    assert_eq!(export.customer_id, customer.id);
    assert_eq!(export.format, ExportFormat::Pdf);
    assert_eq!(export.template, PdfTemplate::Receipt);
    assert_eq!(export.status, ExportStatus::Pending);
    assert_eq!(export.status_filter, StatusFilter::Final);
    queue.assert_pushed_where::<ExportInvoices>(|job| job.tenant_id == tenant.id && job.export_id == export.id);

    let page = app
        .get(format!("/customers/{}", customer.id))
        .acting_as(&owner)
        .await
        .assert_inertia();
    page.equals("can_export", true)
        .equals("default_template", "minimal")
        .has_count("exports", 1)
        .first("exports", |row| {
            row.equals("id", export.id)
                .equals("status", "pending")
                .equals("format", "pdf")
                .equals("template", "receipt")
                .equals("download_url", serde_json::Value::Null)
                .etc()
        });

    // The Downloads card polls just its exports, which skips the invoice queries.
    let invoice_queries = Arc::new(AtomicUsize::new(0));
    db::listen({
        let invoice_queries = invoice_queries.clone();
        move |query| {
            if query.sql.contains("from `invoices`") {
                invoice_queries.fetch_add(1, Ordering::Relaxed);
            }
        }
    });
    page.reload_only(&["exports"])
        .await
        .has_count("exports", 1)
        .missing("invoices")
        .missing("totals");
    assert_eq!(invoice_queries.load(Ordering::Relaxed), 0);
    page.reload_only(&["invoices"]).await.has("invoices");
    assert!(invoice_queries.load(Ordering::Relaxed) > 0);

    Ok(())
}

#[laravel::test]
async fn the_template_defaults_to_the_companys(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = customer_named(&tenant, "Ali Salem").await?;
    invoice_for(&tenant, &owner, &customer, false).await?;
    update!(tenant {
        default_template: PdfTemplate::Classic
    })
    .await?;
    let _queue = queue::fake();

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "zip", "status": "all" }))
        .await
        .assert_redirect();

    assert_eq!(latest_export(&tenant).await?.template, PdfTemplate::Classic);

    Ok(())
}

#[laravel::test]
async fn exports_need_matching_invoices_and_a_valid_format(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = customer_named(&tenant, "Ali Salem").await?;
    invoice_for(&tenant, &owner, &customer, false).await?;
    let queue = queue::fake();

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "pdf", "status": "paid" }))
        .await
        .assert_invalid_messages(&[("status", "no_invoices")]);

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "docx", "status": "all", "template": "fancy" }))
        .await
        .assert_invalid_messages(&[("format", "invalid"), ("template", "invalid")]);

    queue.assert_nothing_pushed();

    Ok(())
}

#[laravel::test]
async fn an_export_holds_at_most_the_cap_of_filtered_invoices(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = customer_named(&tenant, "Ali Salem").await?;
    let cap = usize::try_from(MAX_INVOICES)?;
    in_tenant(&tenant, || async {
        Invoice::factory()
            .count(cap)
            .for_(Invoice::customer, &customer)
            .state(|invoice, _| invoice.status(InvoiceStatus::Final))
            .create()
            .await?;
        Invoice::factory().for_(Invoice::customer, &customer).create().await
    })
    .await?;
    let queue = queue::fake();

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "zip", "status": "all" }))
        .await
        .assert_invalid_messages(&[("status", "too_many_invoices")]);
    queue.assert_nothing_pushed();

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "zip", "status": "final" }))
        .await
        .assert_redirect();
    queue.assert_pushed::<ExportInvoices>();

    Ok(())
}

#[laravel::test]
async fn exports_need_the_bulk_export_permission(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = customer_named(&tenant, "Ali Salem").await?;
    invoice_for(&tenant, &owner, &customer, false).await?;
    let viewer = member_with(&tenant, &[Permission::CustomersView, Permission::InvoicesView]).await?;
    let queue = queue::fake();

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&viewer)
        .json(json!({ "format": "pdf", "status": "all" }))
        .await
        .assert_forbidden();

    app.get(format!("/customers/{}", customer.id))
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("can_export", false)
        .equals("exports", serde_json::Value::Null);

    queue.assert_nothing_pushed();

    Ok(())
}

#[laravel::test]
async fn only_the_requester_downloads_a_ready_export_until_it_expires(app: Application) -> laravel::Result<()> {
    let disk = storage::fake("local")?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let colleague = User::factory().create().await?;
    join(&tenant, &colleague, OWNER).await?;
    let customer = customer_named(&tenant, "Ali Salem").await?;
    invoice_for(&tenant, &owner, &customer, true).await?;
    final_invoice(&tenant, &owner, 1_000).await?;

    app.post(format!("/customers/{}/exports", customer.id))
        .acting_as(&owner)
        .json(json!({ "format": "zip", "status": "all" }))
        .await
        .assert_redirect();

    let export = latest_export(&tenant).await?;
    assert_eq!(export.status, ExportStatus::Ready);
    assert_eq!(export.invoice_count, 1);
    disk.assert_exists(&format!("exports/{}/{}.zip", tenant.id, export.id))
        .await;

    let url = format!("/exports/{}", export.id);
    app.get(&url)
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_download(&format!("Ali Salem-invoices-{}.zip", dates::today()));

    app.get(format!("/customers/{}", customer.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .first("exports", |row| {
            row.equals("status", "ready")
                .satisfies("download_url", |download: String| download.ends_with(&url))
                .etc()
        });

    app.get(&url).acting_as(&colleague).await.assert_not_found();

    app.travel(25.hours());
    app.get(&url).acting_as(&owner).await.assert_status(410);

    Ok(())
}
