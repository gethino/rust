use app::models::{Activity, Customer, CustomerKind, Invoice, InvoiceStatus, Payment, Product};
use app::testing::{in_tenant, member_of_new_tenant};
use laravel::testing::prelude::*;
use serde_json::json;

fn export(files: &[(&str, serde_json::Value)]) -> String {
    let directory = std::env::temp_dir().join(format!("invoiceshelf-export-{}", laravel::str::random(8)));
    std::fs::create_dir_all(&directory).unwrap();
    for (name, rows) in files {
        std::fs::write(directory.join(format!("{name}.json")), rows.to_string()).unwrap();
    }

    directory.display().to_string()
}

#[laravel::test]
async fn it_imports_an_export_with_every_amount_intact(app: Application) -> laravel::Result<()> {
    let (tenant, user) = member_of_new_tenant("Owner").await?;
    let directory = export(&[
        (
            "customers",
            json!([{"id": 7, "name": "School", "contact_name": null, "phone": null, "email": null, "company": true, "address": " Znata  Jadeda ", "location": "32.87, 13.22"}]),
        ),
        (
            "items",
            json!([{"id": 3, "name": "Banner", "price": 4000, "unit": "meter"}]),
        ),
        (
            "invoices",
            json!([
                {"id": 1, "number": "INV-000004", "date": "2026-08-20 23:29:00", "due": null, "status": "SENT", "sub_total": 10000, "discount_val": 1000, "tax": 0, "total": 9000, "due_amount": 4000, "notes": "Rush", "customer_id": 7},
                {"id": 2, "number": "INV-000005", "date": "2026-08-22 10:00:00", "due": "2026-09-01", "status": "DRAFT", "sub_total": 500, "discount_val": 0, "tax": 0, "total": 500, "due_amount": 500, "notes": null, "customer_id": 7}
            ]),
        ),
        (
            "lines",
            json!([
                {"invoice_id": 1, "item_id": 3, "name": "Banner", "description": null, "quantity": "2.50", "price": 4000, "total": 10000, "discount_val": 0, "unit": "meter"},
                {"invoice_id": 2, "item_id": null, "name": "Custom", "description": null, "quantity": "1.00", "price": 500, "total": 500, "discount_val": 0, "unit": null}
            ]),
        ),
        (
            "payments",
            json!([
                {"id": 1, "invoice_id": 1, "amount": 5000, "date": "2026-08-21", "method": "Cash", "ref": "PAY-1", "notes": null},
                {"id": 2, "invoice_id": null, "amount": 700, "date": "2026-08-21", "method": null, "ref": null, "notes": null}
            ]),
        ),
    ]);

    app.command(
        format!(
            "import:invoiceshelf {} {directory} {} --dry-run",
            tenant.slug, user.email
        )
        .as_str(),
    )
    .await
    .assert_successful()
    .assert_output_contains("nothing was written");
    assert!(!in_tenant(&tenant, || Invoice::query().exists()).await?);

    app.command(format!("import:invoiceshelf {} {directory} {}", tenant.slug, user.email).as_str())
        .await
        .assert_successful();

    in_tenant(&tenant, async || -> laravel::Result<()> {
        let customer = Customer::query().first_or_fail().await?;
        assert_eq!(customer.kind, CustomerKind::Company);
        assert_eq!(customer.address.as_deref(), Some("Znata Jadeda"));
        assert_eq!(customer.location.as_deref(), Some("32.87, 13.22"));
        assert_eq!(Product::query().count().await?, 1);
        assert_eq!(Payment::query().count().await?, 1);

        let invoices = Invoice::query().order_by(Invoice::proforma_seq).get().await?;
        assert_eq!(invoices[0].number(), "INV-000004");
        assert_eq!(invoices[0].status, InvoiceStatus::Final);
        assert_eq!(invoices[0].issue_date.to_string(), "2026-08-21");
        assert_eq!(
            (
                invoices[0].total_amount,
                invoices[0].discount_amount,
                invoices[0].amount_paid
            ),
            (9000, 1000, 5000)
        );
        assert_eq!(invoices[1].status, InvoiceStatus::Proforma);
        assert_eq!(invoices[1].proforma_number, "PRO-000005");
        assert!(invoices[1].invoice_number.is_none());

        Ok(())
    })
    .await?;

    app.command(format!("import:invoiceshelf {} {directory} {}", tenant.slug, user.email).as_str())
        .await
        .assert_failed();

    Ok(())
}

#[laravel::test]
async fn it_gives_imported_invoices_their_real_creator_and_time(app: Application) -> laravel::Result<()> {
    let (tenant, user) = member_of_new_tenant("Owner").await?;
    let directory = export(&[
        (
            "customers",
            json!([{"id": 7, "name": "School", "contact_name": null, "phone": null, "email": null}]),
        ),
        ("items", json!([])),
        (
            "invoices",
            json!([
                {"id": 1, "number": "INV-000004", "date": "2026-08-20 23:29:00", "due": null, "status": "SENT", "sub_total": 500, "discount_val": 0, "tax": 0, "total": 500, "due_amount": 500, "notes": null, "customer_id": 7},
                {"id": 2, "number": "INV-000005", "date": "2026-08-22 10:00:00", "due": null, "status": "DRAFT", "sub_total": 500, "discount_val": 0, "tax": 0, "total": 500, "due_amount": 500, "notes": null, "customer_id": 7}
            ]),
        ),
        (
            "lines",
            json!([
                {"invoice_id": 1, "item_id": null, "name": "Custom", "description": null, "quantity": "1.00", "price": 500, "total": 500, "discount_val": 0, "unit": null},
                {"invoice_id": 2, "item_id": null, "name": "Custom", "description": null, "quantity": "1.00", "price": 500, "total": 500, "discount_val": 0, "unit": null}
            ]),
        ),
        ("payments", json!([])),
    ]);
    app.command(format!("import:invoiceshelf {} {directory} {}", tenant.slug, user.email).as_str())
        .await
        .assert_successful();

    let history = format!("{directory}/history.json");
    std::fs::write(
        &history,
        json!([
            {"number": "INV-000004", "created_at": "2026-08-20T21:33:36Z", "creator_name": user.name},
            {"number": "INV-000005", "created_at": "2026-08-22T08:00:00Z", "creator_name": null},
            {"number": "INV-000099", "created_at": "2026-08-22T08:00:00Z", "creator_name": null}
        ])
        .to_string(),
    )
    .unwrap();

    app.command(format!("import:invoiceshelf-history {} {history}", tenant.slug).as_str())
        .await
        .assert_successful()
        .assert_output_contains("2 invoices given their history");

    let invoices = in_tenant(&tenant, || Invoice::query().order_by(Invoice::proforma_seq).get()).await?;
    assert_eq!(invoices[0].created_at.to_string(), "2026-08-20T21:33:36Z");
    let entries = Activity::query()
        .filter(Activity::action.eq("invoice.created"))
        .order_by(Activity::id)
        .get()
        .await?;
    assert_eq!(entries.len(), 2);
    assert_eq!(entries[0].user_id, Some(user.id));
    assert_eq!(entries[1].user_id, None);

    app.command(format!("import:invoiceshelf-history {} {history}", tenant.slug).as_str())
        .await
        .assert_successful()
        .assert_output_contains("0 invoices given their history");

    Ok(())
}
