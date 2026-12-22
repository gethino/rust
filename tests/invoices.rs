use app::actions::invoices::{self as actions, Draft, Line};
use app::models::{Activity, Customer, Invoice, InvoiceItem, InvoiceStatus, OWNER, Permission, Product, Tenant};
use app::testing::{final_invoice, in_tenant, member, member_of_new_tenant, member_with, proforma};
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::Value;

fn form(customer: &Customer, items: Value) -> Value {
    json!({
        "customer_id": customer.id,
        "issue_date": "2026-12-01",
        "due_date": "2026-12-31",
        "items": items,
    })
}

fn tiles() -> Value {
    json!([{ "description": "Tiles", "unit_id": 6, "quantity": "1.5", "unit_price": "12.5" }])
}

async fn invoice_items(tenant: &Tenant, invoice: &Invoice) -> laravel::Result<Vec<InvoiceItem>> {
    in_tenant(tenant, || invoice.items().order_by(InvoiceItem::position).get()).await
}

async fn latest_invoice(tenant: &Tenant) -> laravel::Result<Invoice> {
    in_tenant(tenant, || Invoice::query().order_by(Invoice::id.desc()).first_or_fail()).await
}

#[laravel::test]
async fn a_new_invoice_is_a_numbered_proforma_with_integer_totals(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (customer, product) = in_tenant(&tenant, || async {
        let customer = create!(Customer::factory() {
            name: "Ali Salem",
            company_name: "Sahara Supplies",
            phone: "+218912345678",
            address: "Tripoli",
        })
        .await?;
        let product = Product::factory().create().await?;
        Ok::<_, laravel::Error>((customer, product))
    })
    .await?;

    let mut body = form(
        &customer,
        json!([
            { "product_id": product.id, "description": "Tiles", "unit_id": 6, "quantity": "1.5", "unit_price": "12.5" },
            { "description": "Labour", "unit_id": 9, "quantity": "2", "unit_price": "0.333" },
        ]),
    );
    body["discount_amount"] = json!("1.25");
    body["notes"] = json!("Deliver before noon");

    let response = app.post("/invoices").acting_as(&owner).json(body).await;

    let invoice = latest_invoice(&tenant).await?;
    response.assert_redirect_to(format!("/invoices/{}", invoice.id));
    assert_eq!(invoice.proforma_number, "PRO-0001");
    assert_eq!(invoice.invoice_number, None);
    assert_eq!(invoice.status, InvoiceStatus::Proforma);
    assert_eq!(invoice.discount_amount, 1_250);
    assert_eq!(invoice.total_amount, 18_750 + 666 - 1_250);
    assert_eq!(invoice.amount_paid, 0);
    assert_eq!(invoice.created_by_user_id, owner.id);
    assert_eq!(invoice.customer_snapshot.name, "Ali Salem");
    assert_eq!(
        invoice.customer_snapshot.company_name.as_deref(),
        Some("Sahara Supplies")
    );
    assert_eq!(invoice.customer_snapshot.address.as_deref(), Some("Tripoli"));

    let [tiles, labour] = invoice_items(&tenant, &invoice).await?.try_into().unwrap();
    assert_eq!(tiles.product_id, Some(product.id));
    assert_eq!(
        (tiles.quantity, tiles.unit_price, tiles.line_total),
        (1_500, 12_500, 18_750)
    );
    assert_eq!(tiles.unit_id, 6);
    assert_eq!(
        (labour.quantity, labour.unit_price, labour.line_total),
        (2_000, 333, 666)
    );

    app.post("/invoices")
        .acting_as(&owner)
        .json(form(&customer, self::tiles()))
        .await
        .assert_redirect();
    assert_eq!(latest_invoice(&tenant).await?.proforma_number, "PRO-0002");

    Ok(())
}

#[laravel::test]
async fn numbers_use_the_companys_prefixes(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner) = member_of_new_tenant(OWNER).await?;
    laravel::model::update!(tenant {
        proforma_prefix: "Q",
        invoice_prefix: "F"
    })
    .await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    app.post("/invoices")
        .acting_as(&owner)
        .json(form(&customer, tiles()))
        .await
        .assert_redirect();
    let invoice = latest_invoice(&tenant).await?;
    assert_eq!(invoice.proforma_number, "Q-0001");

    app.post(format!("/invoices/{}/finalization", invoice.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    assert_eq!(latest_invoice(&tenant).await?.invoice_number.as_deref(), Some("F-0001"));

    Ok(())
}

#[laravel::test]
async fn invoice_input_is_validated_field_by_field(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    let mut body = form(
        &customer,
        json!([
            { "description": "", "unit_id": 3, "quantity": "0", "unit_price": "-1" },
            { "description": "Sand", "unit_id": 3, "quantity": "1.2345", "unit_price": "1" },
            { "product_id": 999_999, "description": "Gone", "unit_id": 3, "quantity": "1", "unit_price": "1" },
        ]),
    );
    body["due_date"] = json!("2026-11-30");

    app.post("/invoices")
        .acting_as(&owner)
        .json(body)
        .await
        .assert_status(422)
        .assert_invalid_messages(&[
            ("items.0.description", "required"),
            ("items.0.quantity", "quantity"),
            ("items.0.unit_price", "not_negative"),
            ("items.1.quantity", "quantity"),
            ("items.2.product_id", "product"),
            ("due_date", "due_before_issue"),
        ])
        .assert_valid(&["customer_id", "issue_date"]);

    app.post("/invoices")
        .acting_as(&owner)
        .json(form(&customer, json!([])))
        .await
        .assert_invalid_messages(&[("items", "no_items")]);

    let mut missing = form(&customer, tiles());
    missing["customer_id"] = Value::Null;
    missing["issue_date"] = Value::Null;
    app.post("/invoices")
        .acting_as(&owner)
        .json(missing)
        .await
        .assert_invalid(&["customer_id", "issue_date"]);

    assert_eq!(in_tenant(&tenant, || Invoice::query().count()).await?, 0);

    Ok(())
}

#[laravel::test]
async fn totals_are_checked_together_with_the_other_fields(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    let mut too_much = form(&customer, tiles());
    too_much["discount_amount"] = json!("18.751");
    too_much["notes"] = json!("x".repeat(2001));
    app.post("/invoices")
        .acting_as(&owner)
        .json(too_much)
        .await
        .assert_invalid_messages(&[("discount_amount", "discount_too_large"), ("notes", "too_long")]);

    let mut nothing_left = form(&customer, tiles());
    nothing_left["discount_amount"] = json!("18.75");
    app.post("/invoices")
        .acting_as(&owner)
        .json(nothing_left)
        .await
        .assert_invalid_messages(&[("items", "zero_total")]);

    app.post("/invoices")
        .acting_as(&owner)
        .json(form(
            &customer,
            json!([{ "description": "Free sample", "unit_id": 1, "quantity": "1", "unit_price": "0" }]),
        ))
        .await
        .assert_invalid_messages(&[("items", "zero_total")]);

    Ok(())
}

#[laravel::test]
async fn archived_customers_cannot_be_billed(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let archived = in_tenant(&tenant, || Customer::factory().archived().create()).await?;

    app.post("/invoices")
        .acting_as(&owner)
        .json(form(&archived, tiles()))
        .await
        .assert_invalid_messages(&[("customer_id", "customer")]);

    let mut unknown = form(&archived, tiles());
    unknown["customer_id"] = json!(999_999);
    app.post("/invoices")
        .acting_as(&owner)
        .json(unknown)
        .await
        .assert_invalid_messages(&[("customer_id", "customer")]);

    Ok(())
}

#[laravel::test]
async fn the_form_offers_active_customers_and_products(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || async {
        Customer::factory().archived().create().await?;
        Product::factory().create().await?;
        Product::factory().inactive().create().await?;
        Customer::factory().create().await
    })
    .await?;

    app.get(format!("/invoices/create?customer_id={}", customer.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("invoices/Form")
        .equals("invoice", Value::Null)
        .has_count("customers", 1)
        .has_count("products", 1)
        .has_count("units", 11)
        .equals("customer_id", customer.id)
        .equals("today", app::support::dates::today().to_string());

    Ok(())
}

#[laravel::test]
async fn a_proforma_is_edited_with_its_lines_replaced(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 10_000).await?;
    let (old_customer, new_customer) = in_tenant(&tenant, || async {
        let old = Customer::find_or_fail(invoice.customer_id).await?;
        Ok::<_, laravel::Error>((old, Customer::factory().create().await?))
    })
    .await?;
    app.post(format!("/customers/{}/archive", old_customer.id))
        .acting_as(&owner)
        .await
        .assert_redirect();

    app.get(format!("/invoices/{}/edit", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("invoices/Form")
        .equals("invoice.proforma_number", "PRO-0001")
        .has_count("invoice.items", 1)
        .has_count("customers", 2);

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(form(&old_customer, tiles()))
        .await
        .assert_redirect_to(format!("/invoices/{}", invoice.id));

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(form(
            &new_customer,
            json!([
                { "description": "Sand", "unit_id": 4, "quantity": "2", "unit_price": "40" },
                { "description": "Cement", "unit_id": 2, "quantity": "3", "unit_price": "5" },
            ]),
        ))
        .await
        .assert_redirect();

    let invoice = in_tenant(&tenant, || Invoice::find_or_fail(invoice.id)).await?;
    assert_eq!(invoice.customer_id, new_customer.id);
    assert_eq!(invoice.customer_snapshot.name, new_customer.name);
    assert_eq!(invoice.total_amount, 95_000);
    assert_eq!(invoice.proforma_number, "PRO-0001");
    let descriptions: Vec<_> = invoice_items(&tenant, &invoice)
        .await?
        .into_iter()
        .map(|item| item.description)
        .collect();
    assert_eq!(descriptions, ["Sand", "Cement"]);

    Ok(())
}

#[laravel::test]
async fn an_unpaid_final_invoice_stays_editable_down_to_what_is_paid(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 100_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(invoice.customer_id)).await?;
    let lines = |price: &str| json!([{ "description": "Goods", "unit_id": 1, "quantity": "1", "unit_price": price }]);

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(form(&customer, lines("80")))
        .await
        .assert_redirect();
    let edited = in_tenant(&tenant, || Invoice::find_or_fail(invoice.id)).await?;
    assert_eq!((edited.status, edited.total_amount), (InvoiceStatus::Final, 80_000));
    assert_eq!(edited.invoice_number.as_deref(), Some("INV-0001"));

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "50", "paid_at": app::support::dates::today(), "method": "cash" }))
        .await
        .assert_redirect();

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(form(&customer, lines("49.999")))
        .await
        .assert_invalid_messages(&[("discount_amount", "below_paid")]);

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(form(&customer, lines("50")))
        .await
        .assert_redirect();
    let settled = in_tenant(&tenant, || Invoice::find_or_fail(invoice.id)).await?;
    assert_eq!((settled.status, settled.amount_paid), (InvoiceStatus::Paid, 50_000));

    Ok(())
}

#[laravel::test]
async fn paid_and_cancelled_invoices_are_locked(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let paid = final_invoice(&tenant, &owner, 10_000).await?;
    let cancelled = proforma(&tenant, &owner, 10_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(paid.customer_id)).await?;

    app.post(format!("/invoices/{}/payments", paid.id))
        .acting_as(&owner)
        .json(json!({ "amount": "10", "paid_at": app::support::dates::today(), "method": "card" }))
        .await
        .assert_redirect();
    app.post(format!("/invoices/{}/cancellation", cancelled.id))
        .acting_as(&owner)
        .await
        .assert_redirect();

    for invoice in [&paid, &cancelled] {
        app.get(format!("/invoices/{}/edit", invoice.id))
            .acting_as(&owner)
            .await
            .assert_forbidden();
        app.put(format!("/invoices/{}", invoice.id))
            .acting_as(&owner)
            .json(form(&customer, tiles()))
            .await
            .assert_forbidden();
    }

    let paid = in_tenant(&tenant, || Invoice::find_or_fail(paid.id)).await?;
    assert_eq!((paid.status, paid.total_amount), (InvoiceStatus::Paid, 10_000));

    Ok(())
}

#[laravel::test]
async fn finalizing_assigns_sequential_invoice_numbers_once(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let first = proforma(&tenant, &owner, 10_000).await?;
    let second = proforma(&tenant, &owner, 20_000).await?;
    let archived = in_tenant(&tenant, || async {
        let mut customer = Customer::find_or_fail(second.customer_id).await?;
        laravel::model::update!(customer { name: "Renamed" }).await?;
        Ok::<_, laravel::Error>(customer)
    })
    .await?;

    for invoice in [&second, &first] {
        app.post(format!("/invoices/{}/finalization", invoice.id))
            .acting_as(&owner)
            .await
            .assert_redirect_to(format!("/invoices/{}", invoice.id));
    }

    let second = in_tenant(&tenant, || Invoice::find_or_fail(second.id)).await?;
    let first = in_tenant(&tenant, || Invoice::find_or_fail(first.id)).await?;
    assert_eq!(second.invoice_number.as_deref(), Some("INV-0001"));
    assert_eq!(first.invoice_number.as_deref(), Some("INV-0002"));
    assert_eq!(second.status, InvoiceStatus::Final);
    assert!(second.finalized_at.is_some());
    assert_eq!(
        second.customer_snapshot.name, archived.name,
        "the snapshot is refreshed"
    );

    app.post(format!("/invoices/{}/finalization", first.id))
        .acting_as(&owner)
        .await
        .assert_forbidden();
    let first = in_tenant(&tenant, || Invoice::find_or_fail(first.id)).await?;
    assert_eq!(first.invoice_number.as_deref(), Some("INV-0002"));

    Ok(())
}

#[laravel::test]
async fn only_invoices_without_payments_are_cancelled(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let draft = proforma(&tenant, &owner, 10_000).await?;
    let unpaid = final_invoice(&tenant, &owner, 10_000).await?;
    let part_paid = final_invoice(&tenant, &owner, 10_000).await?;

    app.post(format!("/invoices/{}/payments", part_paid.id))
        .acting_as(&owner)
        .json(json!({ "amount": "1", "paid_at": app::support::dates::today(), "method": "cash" }))
        .await
        .assert_redirect();

    for invoice in [&draft, &unpaid] {
        app.post(format!("/invoices/{}/cancellation", invoice.id))
            .acting_as(&owner)
            .await
            .assert_redirect_to(format!("/invoices/{}", invoice.id));
        let invoice = in_tenant(&tenant, || Invoice::find_or_fail(invoice.id)).await?;
        assert_eq!(invoice.status, InvoiceStatus::Cancelled);
        assert!(invoice.cancelled_at.is_some());
    }

    app.post(format!("/invoices/{}/cancellation", part_paid.id))
        .acting_as(&owner)
        .await
        .assert_forbidden()
        .assert_see("has_payments");
    app.post(format!("/invoices/{}/cancellation", draft.id))
        .acting_as(&owner)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_list_filters_by_status_and_searches_numbers_and_customers(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    proforma(&tenant, &owner, 10_000).await?;
    let finalized = final_invoice(&tenant, &owner, 20_000).await?;

    app.get("/invoices")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("invoices/Index")
        .has_count("invoices.data", 2)
        .equals("invoices.data.0.number", "INV-0001")
        .equals("invoices.data.0.proforma_number", "PRO-0002")
        .equals(
            "invoices.data.0.customer_name",
            finalized.customer_snapshot.name.as_str(),
        )
        .equals("invoices.data.0.total_amount", 20_000)
        .equals("invoices.data.1.number", "PRO-0001")
        .equals("invoices.data.1.invoice_number", Value::Null)
        .equals(
            "filters",
            json!({ "q": "", "status": "all", "project": null, "sort": null, "dir": null }),
        )
        .equals("can_create", true);

    app.get("/invoices?status=proforma")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 1)
        .equals("invoices.data.0.status", "proforma");

    app.get("/invoices?status=bogus&q=INV-0001")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 1)
        .equals("filters.status", "all");

    let name = finalized.customer_snapshot.name.clone();
    app.get(format!("/invoices?q={}", name.split_whitespace().next().unwrap()))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("invoices.data.0.id", finalized.id);

    Ok(())
}

#[laravel::test]
async fn an_invoices_line_items_come_alone_for_the_quick_look(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 30_000).await?;
    let stranger = member_with(&tenant, &[]).await?;

    let items = app
        .get(format!("/invoices/{}/items", invoice.id))
        .acting_as(&owner)
        .await;
    items.assert_ok();
    let items: Value = items.json();
    assert_eq!(items[0]["line_total"], 30_000);

    app.get(format!("/invoices/{}/items", invoice.id))
        .acting_as(&stranger)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_invoice_page_shows_totals_payments_and_what_the_member_may_do(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 30_000).await?;
    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "10", "paid_at": "2026-12-01", "method": "bank_transfer", "reference": "TRX-9" }))
        .await
        .assert_redirect();

    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("invoices/Show")
        .equals("invoice.status", "final")
        .equals("invoice.invoice_number", "INV-0001")
        .equals("invoice.subtotal", 30_000)
        .equals("invoice.amount_paid", 10_000)
        .equals("invoice.balance", 20_000)
        .equals("invoice.items.0.quantity", 1_000)
        .equals("invoice.items.0.line_total", 30_000)
        .has_count("payments", 1)
        .equals("payments.0.method", "bank_transfer")
        .equals("payments.0.reference", "TRX-9")
        .equals("payments.0.reversed_at", Value::Null)
        .equals(
            "can",
            json!({ "update": true, "finalize": false, "cancel": false, "record_payment": true, "reverse_payment": true, "assign_project": false }),
        )
        .equals("payment_methods", json!(["cash", "card", "cheque", "bank_transfer"]));

    let viewer = member_with(&tenant, &[Permission::InvoicesView]).await?;
    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("payments", Value::Null)
        .equals(
            "can",
            json!({ "update": false, "finalize": false, "cancel": false, "record_payment": false, "reverse_payment": false, "assign_project": false }),
        );

    Ok(())
}

#[laravel::test]
async fn an_invoice_links_to_its_newer_and_older_neighbours(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let first = final_invoice(&tenant, &owner, 10_000).await?;
    let second = final_invoice(&tenant, &owner, 20_000).await?;
    let third = final_invoice(&tenant, &owner, 30_000).await?;

    app.get(format!("/invoices/{}", second.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("newer.id", third.id)
        .equals("older.id", first.id);

    app.get(format!("/invoices/{}", third.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("newer", Value::Null)
        .equals("older.id", second.id);

    app.get(format!("/invoices/{}", first.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("older", Value::Null);

    Ok(())
}

#[laravel::test]
async fn permissions_gate_each_invoice_action(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 10_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(invoice.customer_id)).await?;
    let viewer = member_with(&tenant, &[Permission::InvoicesView]).await?;
    let editor = member_with(&tenant, &[Permission::InvoicesView, Permission::InvoicesCreateEdit]).await?;
    let outsider = member_with(&tenant, &[Permission::CustomersView]).await?;

    app.get("/invoices").await.assert_redirect_to("/login");
    app.get("/invoices").acting_as(&outsider).await.assert_forbidden();
    app.get(format!("/invoices/{}", invoice.id))
        .acting_as(&outsider)
        .await
        .assert_forbidden();

    app.get("/invoices")
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("can_create", false);
    app.get("/invoices/create").acting_as(&viewer).await.assert_forbidden();
    app.post("/invoices")
        .acting_as(&viewer)
        .json(form(&customer, tiles()))
        .await
        .assert_forbidden();
    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&viewer)
        .json(form(&customer, tiles()))
        .await
        .assert_forbidden();

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&editor)
        .json(form(&customer, tiles()))
        .await
        .assert_redirect();
    app.post(format!("/invoices/{}/finalization", invoice.id))
        .acting_as(&editor)
        .await
        .assert_forbidden();
    app.post(format!("/invoices/{}/cancellation", invoice.id))
        .acting_as(&editor)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn another_companys_invoices_are_not_found(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;
    let (other, other_owner) = member_of_new_tenant(OWNER).await?;
    proforma(&other, &other_owner, 10_000).await?;
    let foreign = proforma(&other, &other_owner, 10_000).await?;

    app.get(format!("/invoices/{}", foreign.id))
        .acting_as(&owner)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn edits_below_what_is_paid_fail_with_the_other_errors(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 100_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(invoice.customer_id)).await?;
    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "50", "paid_at": "2026-12-01", "method": "cash" }))
        .await
        .assert_redirect();

    let mut body = form(
        &customer,
        json!([{ "description": "Goods", "unit_id": 1, "quantity": "1", "unit_price": "40" }]),
    );
    body["notes"] = json!("x".repeat(2001));
    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(body)
        .await
        .assert_invalid_messages(&[("discount_amount", "below_paid"), ("notes", "too_long")]);

    Ok(())
}

#[laravel::test]
async fn an_edit_rechecks_payments_that_landed_after_it_loaded(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let member = member(&tenant, &owner).await?;
    let stale = final_invoice(&tenant, &owner, 100_000).await?;
    app.post(format!("/invoices/{}/payments", stale.id))
        .acting_as(&owner)
        .json(json!({ "amount": "60", "paid_at": "2026-12-01", "method": "cash" }))
        .await
        .assert_redirect();

    let draft = Draft {
        customer_id: stale.customer_id,
        issue_date: stale.issue_date,
        due_date: None,
        discount: 0,
        notes: None,
        project_id: None,
        lines: vec![Line {
            product_id: None,
            description: "Goods".to_owned(),
            unit_id: 1,
            quantity: 1000,
            unit_price: 50_000,
        }],
    };
    let error = in_tenant(&tenant, || actions::update(&member, &stale, draft))
        .await
        .unwrap_err();
    assert_eq!(error.status(), 422);

    let invoice = in_tenant(&tenant, || Invoice::find_or_fail(stale.id)).await?;
    assert_eq!((invoice.total_amount, invoice.amount_paid), (100_000, 60_000));

    Ok(())
}

#[laravel::test]
async fn a_second_finalize_of_the_same_proforma_keeps_its_number(_app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let member = member(&tenant, &owner).await?;
    let stale = proforma(&tenant, &owner, 10_000).await?;

    in_tenant(&tenant, || actions::finalize(&member, &stale)).await?;
    let error = in_tenant(&tenant, || actions::finalize(&member, &stale))
        .await
        .unwrap_err();
    assert_eq!(error.status(), 403);
    assert!(error.to_string().contains("not_proforma"), "{error}");

    let invoice = in_tenant(&tenant, || Invoice::find_or_fail(stale.id)).await?;
    assert_eq!(
        (invoice.invoice_seq, invoice.invoice_number.as_deref()),
        (Some(1), Some("INV-0001"))
    );

    Ok(())
}

#[laravel::test]
async fn a_cancel_rechecks_payments_that_landed_after_it_loaded(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let member = member(&tenant, &owner).await?;
    let stale = final_invoice(&tenant, &owner, 10_000).await?;
    app.post(format!("/invoices/{}/payments", stale.id))
        .acting_as(&owner)
        .json(json!({ "amount": "1", "paid_at": "2026-12-01", "method": "cash" }))
        .await
        .assert_redirect();

    let error = in_tenant(&tenant, || actions::cancel(&member, &stale))
        .await
        .unwrap_err();
    assert_eq!(error.status(), 403);
    assert!(error.to_string().contains("has_payments"), "{error}");
    let invoice = in_tenant(&tenant, || Invoice::find_or_fail(stale.id)).await?;
    assert_eq!(invoice.status, InvoiceStatus::Final);

    Ok(())
}

#[laravel::test]
async fn a_bad_amount_is_reported_on_its_own_line_only(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    for (quantity, price, field) in [("1", "-5", "items.0.unit_price"), ("-1", "5", "items.0.quantity")] {
        app.post("/invoices")
            .acting_as(&owner)
            .json(form(
                &customer,
                json!([{ "description": "Goods", "unit_id": 1, "quantity": quantity, "unit_price": price }]),
            ))
            .await
            .assert_invalid(&[field])
            .assert_valid(&["discount_amount", "items"]);
    }

    Ok(())
}

#[laravel::test]
async fn totals_a_browser_cannot_add_exactly_are_too_large(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;
    let line = json!({ "description": "Bulk", "unit_id": 4, "quantity": "1000000", "unit_price": "1000000" });

    app.post("/invoices")
        .acting_as(&owner)
        .json(form(&customer, json!([line, line])))
        .await
        .assert_invalid_messages(&[("items", "too_large")]);
    app.post("/invoices")
        .acting_as(&owner)
        .json(form(&customer, json!([line])))
        .await
        .assert_redirect();

    Ok(())
}

#[laravel::test]
async fn members_who_may_not_edit_get_no_hints_from_validation(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 100_000).await?;
    let viewer = member_with(&tenant, &[Permission::InvoicesView]).await?;
    let archived = in_tenant(&tenant, || Customer::factory().archived().create()).await?;
    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .json(json!({ "amount": "50", "paid_at": "2026-12-01", "method": "cash" }))
        .await
        .assert_redirect();

    let below_paid = json!([{ "description": "Goods", "unit_id": 1, "quantity": "1", "unit_price": "1" }]);
    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&viewer)
        .json(form(&archived, below_paid))
        .await
        .assert_forbidden();
    app.post("/invoices")
        .acting_as(&viewer)
        .json(form(&archived, tiles()))
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn lines_are_kept_in_the_order_they_are_sent(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 1_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(invoice.customer_id)).await?;
    let line = |name: &str| json!({ "description": name, "unit_id": 1, "quantity": "1", "unit_price": "1" });

    for order in [["A", "B", "C"], ["C", "A", "B"]] {
        app.put(format!("/invoices/{}", invoice.id))
            .acting_as(&owner)
            .json(form(&customer, json!(order.map(line))))
            .await
            .assert_redirect();
        let saved = invoice_items(&tenant, &invoice).await?;
        let names: Vec<_> = saved.iter().map(|item| item.description.as_str()).collect();
        assert_eq!(names, order);
        assert_eq!(saved.iter().map(|item| item.position).collect::<Vec<_>>(), [0, 1, 2]);
    }

    Ok(())
}

#[laravel::test]
async fn an_edit_records_what_it_changed(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = proforma(&tenant, &owner, 10_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(invoice.customer_id)).await?;

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(form(
            &customer,
            json!([
                { "description": "Goods", "unit_id": 6, "quantity": "3", "unit_price": "10" },
                { "description": "Sand", "unit_id": 4, "quantity": "2", "unit_price": "40" },
            ]),
        ))
        .await
        .assert_redirect();

    let entry = Activity::query()
        .filter(Activity::action.eq("invoice.updated"))
        .first_or_fail()
        .await?;
    let changes: Value = serde_json::from_str(entry.changes.as_deref().unwrap_or("[]")).unwrap();
    let fields: Vec<&str> = changes
        .as_array()
        .unwrap()
        .iter()
        .map(|change| change["field"].as_str().unwrap())
        .collect();

    assert!(fields.contains(&"item.quantity"));
    assert!(fields.contains(&"item.added"));
    assert!(fields.contains(&"total"));
    assert!(!fields.contains(&"item.price"));

    Ok(())
}
