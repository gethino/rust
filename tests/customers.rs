use app::models::{Customer, CustomerKind, Invoice, OWNER, Permission, Tenant};
use app::testing::{final_invoice, in_tenant, member_of_new_tenant, member_with, proforma};
use laravel::model::create;
use laravel::testing::prelude::*;

async fn customers_of(tenant: &Tenant) -> laravel::Result<Vec<Customer>> {
    in_tenant(tenant, || Customer::query().order_by(Customer::id).get()).await
}

#[laravel::test]
async fn the_list_shows_active_customers_and_searches_by_name_or_local_phone(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || async {
        create!(Customer::factory() { name: "Ali Salem", phone: "+218912345678" }).await?;
        create!(Customer::factory() { name: "Huda Omar", phone: "+218925550000" }).await?;
        Customer::factory().archived().create().await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    app.get("/customers")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("customers/Index")
        .has_count("customers.data", 2)
        .equals("can_manage", true);

    app.get("/customers?q=0912")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("customers.data", 1)
        .equals("customers.data.0.name", "Ali Salem");

    app.get("/customers?q=huda")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("customers.data", 1)
        .equals("customers.data.0.name", "Huda Omar");

    app.get("/customers?archived=true")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("customers.data", 1);

    Ok(())
}

#[laravel::test]
async fn customers_are_stored_whatsapp_ready(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/customers")
        .acting_as(&owner)
        .form([
            ("kind", "person_in_company"),
            ("company_name", "Sahara Supplies"),
            ("name", "Omar"),
            ("phone", "091 234 5678"),
            ("email", "Omar@Example.com"),
            ("address", ""),
        ])
        .await
        .assert_redirect_to("/customers");

    let [customer] = customers_of(&tenant).await?.try_into().unwrap();
    assert_eq!(customer.kind, CustomerKind::PersonInCompany);
    assert_eq!(customer.company_name.as_deref(), Some("Sahara Supplies"));
    assert_eq!(customer.phone, "+218912345678");
    assert_eq!(customer.email.as_deref(), Some("omar@example.com"));
    assert_eq!(customer.address, None);

    Ok(())
}

#[laravel::test]
async fn only_a_contact_person_keeps_a_company_name(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/customers")
        .acting_as(&owner)
        .form([("kind", "person_in_company"), ("name", "Omar"), ("phone", "0912345678")])
        .await
        .assert_invalid(&["company_name"]);

    app.post("/customers")
        .acting_as(&owner)
        .form([
            ("kind", "company"),
            ("company_name", "Ignored"),
            ("name", "Sahara Supplies"),
            ("phone", "0912345678"),
        ])
        .await
        .assert_redirect();

    let [customer] = customers_of(&tenant).await?.try_into().unwrap();
    assert_eq!(customer.company_name, None);

    Ok(())
}

#[laravel::test]
async fn a_location_is_kept_and_the_form_suggests_companies_already_on_file(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/customers")
        .acting_as(&owner)
        .form([
            ("kind", "person_in_company"),
            ("company_name", "Amly School"),
            ("name", "Omar"),
            ("phone", "0912345678"),
            ("location", "https://maps.app.goo.gl/abc123"),
        ])
        .await
        .assert_redirect();
    app.post("/customers")
        .acting_as(&owner)
        .form([
            ("kind", "company"),
            ("name", "Sahara Supplies"),
            ("phone", "0922345678"),
        ])
        .await
        .assert_redirect();

    let customers = customers_of(&tenant).await?;
    assert_eq!(customers[0].location.as_deref(), Some("https://maps.app.goo.gl/abc123"));
    assert_eq!(customers[1].location, None);

    app.get("/customers/create")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("companies", json!(["Amly School", "Sahara Supplies"]));

    Ok(())
}

#[laravel::test]
async fn phones_must_be_reachable_numbers(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    for phone in ["12", "+1 234 567 890 123 456", ""] {
        app.post("/customers")
            .acting_as(&owner)
            .form([("kind", "person"), ("name", "Omar"), ("phone", phone)])
            .await
            .assert_invalid(&["phone"]);
    }

    app.post("/customers")
        .acting_as(&owner)
        .form([("kind", "person"), ("name", ""), ("phone", "12")])
        .await
        .assert_invalid(&["name", "phone"]);

    Ok(())
}

#[laravel::test]
async fn phones_typed_on_an_arabic_keyboard_are_understood(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/customers")
        .acting_as(&owner)
        .form([("kind", "person"), ("name", "علي"), ("phone", "٠٩١٢٣٤٥٦٧٨")])
        .await
        .assert_redirect_to("/customers");

    let [customer] = customers_of(&tenant).await?.try_into().unwrap();
    assert_eq!(customer.phone, "+218912345678");

    app.get("/customers?q=٠٩١٢")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("customers.data", 1);

    Ok(())
}

#[laravel::test]
async fn customers_are_edited_archived_and_restored(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    app.get(format!("/customers/{}/edit", customer.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("customers/Form")
        .equals("customer.name", customer.name.as_str());

    app.put(format!("/customers/{}", customer.id))
        .acting_as(&owner)
        .form([("kind", "person"), ("name", "Renamed"), ("phone", "+44 20 7946 0958")])
        .await
        .assert_redirect_to("/customers");

    app.post(format!("/customers/{}/archive", customer.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    let [archived] = customers_of(&tenant).await?.try_into().unwrap();
    assert_eq!(archived.name, "Renamed");
    assert_eq!(archived.phone, "+442079460958");
    assert!(archived.archived_at.is_some());

    app.delete(format!("/customers/{}/archive", customer.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    let [restored] = customers_of(&tenant).await?.try_into().unwrap();
    assert!(restored.archived_at.is_none());

    Ok(())
}

#[laravel::test]
async fn permissions_gate_viewing_and_managing(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;
    let viewer = member_with(&tenant, &[Permission::CustomersView]).await?;
    let outsider = member_with(&tenant, &[Permission::ProductsView]).await?;

    app.get("/customers")
        .acting_as(&viewer)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("can_manage", false);
    app.get("/customers/create").acting_as(&viewer).await.assert_forbidden();
    app.post(format!("/customers/{}/archive", customer.id))
        .acting_as(&viewer)
        .await
        .assert_forbidden();

    app.get("/customers").acting_as(&outsider).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn another_companys_customers_are_not_found(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;
    let (other, _) = member_of_new_tenant(OWNER).await?;
    let foreign = in_tenant(&other, || Customer::factory().create()).await?;

    app.get(format!("/customers/{}/edit", foreign.id))
        .acting_as(&owner)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn the_customer_hub_totals_final_invoices_and_filters_by_status(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let billed = final_invoice(&tenant, &owner, 30_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(billed.customer_id)).await?;
    app.post(format!("/invoices/{}/payments", billed.id))
        .acting_as(&owner)
        .json(json!({ "amount": "12.5", "paid_at": app::support::dates::today(), "method": "cash" }))
        .await
        .assert_redirect();
    app.post("/invoices")
        .acting_as(&owner)
        .json(json!({
            "customer_id": customer.id,
            "issue_date": app::support::dates::today(),
            "items": [{ "description": "Quote", "scale": "piece", "quantity": "1", "unit_price": "99" }],
        }))
        .await
        .assert_redirect();
    proforma(&tenant, &owner, 50_000).await?;

    // A fully paid invoice counts toward the totals; a cancelled one doesn't.
    for unit_price in ["20", "5"] {
        app.post("/invoices")
            .acting_as(&owner)
            .json(json!({
                "customer_id": customer.id,
                "issue_date": app::support::dates::today(),
                "items": [{ "description": "Goods", "scale": "piece", "quantity": "1", "unit_price": unit_price }],
            }))
            .await
            .assert_redirect();
    }
    let ids: Vec<u64> = in_tenant(&tenant, || {
        Invoice::query()
            .filter(Invoice::customer_id.eq(customer.id))
            .order_by(Invoice::id)
            .get()
    })
    .await?
    .iter()
    .map(|invoice| invoice.id)
    .collect();
    let [.., settled, voided] = ids[..] else {
        panic!("expected the two new invoices")
    };
    for id in [settled, voided] {
        app.post(format!("/invoices/{id}/finalization"))
            .acting_as(&owner)
            .await
            .assert_redirect();
    }
    app.post(format!("/invoices/{settled}/payments"))
        .acting_as(&owner)
        .json(json!({ "amount": "20", "paid_at": app::support::dates::today(), "method": "cash" }))
        .await
        .assert_redirect();
    app.post(format!("/invoices/{voided}/cancellation"))
        .acting_as(&owner)
        .await
        .assert_redirect();

    app.get(format!("/customers/{}", customer.id))
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("customers/Show")
        .equals("customer.id", customer.id)
        .has_count("invoices.data", 4)
        .equals("filters", json!({ "status": "all" }))
        .equals(
            "totals",
            json!({ "invoiced": 50_000, "paid": 32_500, "balance": 17_500 }),
        )
        .equals("can_manage", true)
        .equals("can_create_invoice", true);

    app.get(format!("/customers/{}?status=final", customer.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 1)
        .equals("invoices.data.0.id", billed.id)
        .equals("filters.status", "final");

    for (status, id) in [("paid", settled), ("cancelled", voided)] {
        app.get(format!("/customers/{}?status={status}", customer.id))
            .acting_as(&owner)
            .await
            .assert_inertia()
            .has_count("invoices.data", 1)
            .equals("invoices.data.0.id", id);
    }

    Ok(())
}

#[laravel::test]
async fn the_customer_hub_hides_invoices_from_members_who_may_not_view_them(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;
    let viewer = member_with(&tenant, &[Permission::CustomersView]).await?;
    let outsider = member_with(&tenant, &[Permission::InvoicesView]).await?;

    app.get(format!("/customers/{}", customer.id))
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("invoices", serde_json::Value::Null)
        .equals("totals", serde_json::Value::Null)
        .equals("can_manage", false)
        .equals("can_create_invoice", false);

    app.get(format!("/customers/{}", customer.id))
        .acting_as(&outsider)
        .await
        .assert_forbidden();

    Ok(())
}
