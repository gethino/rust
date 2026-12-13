use app::models::{CountMode, Locale, Module, OWNER, Payment, PaymentMethod, Permission, Product, Register, Tenant};
use app::testing::{enable_module, in_tenant, member_of_new_tenant, member_with};
use laravel::db::Json;
use laravel::model::{create, update};
use laravel::testing::prelude::*;

async fn shop() -> laravel::Result<(Tenant, app::models::User, Product)> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    enable_module(&tenant, Module::Pos).await?;
    let product = in_tenant(
        &tenant,
        || create!(Product::factory() { name: "Tiles", default_price: 12_500 }),
    )
    .await?;

    Ok((tenant, owner, product))
}

fn sale(product: &Product, method: &str) -> serde_json::Value {
    json!({ "method": method, "items": [{ "product_id": product.id, "quantity": "2" }] })
}

async fn registers(tenant: &Tenant) -> laravel::Result<Vec<Register>> {
    in_tenant(tenant, || Register::query().order_by(Register::id).get()).await
}

async fn accept_cards(tenant: &Tenant) -> laravel::Result<()> {
    let mut tenant = tenant.clone();
    update!(tenant {
        pos_payment_methods: Json(vec![PaymentMethod::Card])
    })
    .await?;

    Ok(())
}

#[laravel::test]
async fn a_sale_needs_an_open_register_and_lands_in_it(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "cash"))
        .await
        .assert_invalid(&["register"]);

    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "50" }))
        .await
        .assert_redirect_to("/pos");
    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "cash"))
        .await
        .assert_redirect();

    let [register] = registers(&tenant).await?.try_into().unwrap();
    assert_eq!((register.opening_float, register.cashier_user_id), (50_000, owner.id));
    let payment = in_tenant(&tenant, || Payment::query().first_or_fail()).await?;
    assert_eq!(payment.register_id, Some(register.id));

    Ok(())
}

#[laravel::test]
async fn a_cashier_has_one_open_register_and_the_next_starts_from_the_last_count(
    app: Application,
) -> laravel::Result<()> {
    let (tenant, owner, _) = shop().await?;

    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "10" }))
        .await
        .assert_redirect();
    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "10" }))
        .await
        .assert_invalid(&["opening_float"]);

    let [register] = registers(&tenant).await?.try_into().unwrap();
    app.post(format!("/registers/{}/closure", register.id))
        .acting_as(&owner)
        .json(json!({ "counted_cash": "12.500" }))
        .await
        .assert_redirect_to(format!("/registers/{}", register.id));

    app.get("/pos")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("suggested_float", 12_500)
        .missing("register.id");

    Ok(())
}

#[laravel::test]
async fn closing_records_what_the_register_should_hold_and_what_was_counted(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;
    accept_cards(&tenant).await?;

    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "50" }))
        .await
        .assert_redirect();
    for method in ["cash", "cash", "card"] {
        app.post("/pos/sales")
            .acting_as(&owner)
            .json(sale(&product, method))
            .await
            .assert_redirect();
    }
    let payments = in_tenant(&tenant, || Payment::query().order_by(Payment::id).get()).await?;
    app.post(format!("/payments/{}/reversal", payments[1].id))
        .acting_as(&owner)
        .await
        .assert_redirect();

    let [register] = registers(&tenant).await?.try_into().unwrap();
    app.get(format!("/registers/{}/closure", register.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("registers/Close")
        .equals("expected_cash", 75_000)
        .equals("totals.reversed_count", 1);

    app.post(format!("/registers/{}/closure", register.id))
        .acting_as(&owner)
        .json(json!({ "counted_cash": "74", "note": "  short a note  " }))
        .await
        .assert_redirect();

    let [closed] = registers(&tenant).await?.try_into().unwrap();
    assert_eq!(
        (closed.expected_cash, closed.counted_cash, closed.difference()),
        (Some(75_000), Some(74_000), Some(-1_000))
    );
    assert_eq!(closed.note.as_deref(), Some("short a note"));
    assert_eq!(closed.closed_by_user_id, Some(owner.id));
    let totals = closed.totals.clone().unwrap();
    assert_eq!(totals.methods.len(), 2);
    assert_eq!((totals.methods[0].amount, totals.methods[1].amount), (25_000, 25_000));
    assert_eq!(totals.reversed_cash, 25_000);

    app.post(format!("/payments/{}/reversal", payments[0].id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    let [after] = registers(&tenant).await?.try_into().unwrap();
    assert_eq!(after.totals, closed.totals, "a closed register never changes");

    app.post(format!("/registers/{}/closure", register.id))
        .acting_as(&owner)
        .json(json!({ "counted_cash": "1" }))
        .await
        .assert_forbidden();
    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "cash"))
        .await
        .assert_invalid(&["register"]);

    Ok(())
}

#[laravel::test]
async fn denominations_add_up_when_the_company_counts_that_way(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;
    let mut company = tenant.clone();
    update!(company {
        register_count_mode: CountMode::Denominations
    })
    .await?;
    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "0" }))
        .await
        .assert_redirect();
    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "cash"))
        .await
        .assert_redirect();
    let [register] = registers(&tenant).await?.try_into().unwrap();
    let path = format!("/registers/{}/closure", register.id);

    app.post(&path)
        .acting_as(&owner)
        .json(json!({ "counts": [{ "denomination": 7, "count": 1 }] }))
        .await
        .assert_invalid(&["counts"]);
    app.post(&path)
        .acting_as(&owner)
        .json(json!({ "counts": [{ "denomination": 20_000, "count": 1 }, { "denomination": 5_000, "count": 1 }] }))
        .await
        .assert_redirect();

    let [closed] = registers(&tenant).await?.try_into().unwrap();
    assert_eq!((closed.counted_cash, closed.difference()), (Some(25_000), Some(0)));
    assert!(closed.count_breakdown.is_some());

    Ok(())
}

#[laravel::test]
async fn cashiers_see_their_own_registers_and_managers_see_all(app: Application) -> laravel::Result<()> {
    let (tenant, owner, _) = shop().await?;
    let other = member_with(&tenant, &[Permission::PosSell]).await?;
    let manager = member_with(&tenant, &[Permission::RegistersManage]).await?;
    let outsider = member_with(&tenant, &[Permission::CustomersView]).await?;

    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "0" }))
        .await
        .assert_redirect();
    app.post("/registers")
        .acting_as(&other)
        .json(json!({ "opening_float": "0" }))
        .await
        .assert_redirect();
    let [first, second] = registers(&tenant).await?.try_into().unwrap();

    app.get("/registers")
        .acting_as(&other)
        .await
        .assert_inertia()
        .has_count("registers.data", 1);
    app.get("/registers")
        .acting_as(&manager)
        .await
        .assert_inertia()
        .has_count("registers.data", 2);
    app.get("/registers").acting_as(&outsider).await.assert_forbidden();

    app.get(format!("/registers/{}", first.id))
        .acting_as(&other)
        .await
        .assert_forbidden();
    app.post(format!("/registers/{}/closure", first.id))
        .acting_as(&other)
        .json(json!({ "counted_cash": "0" }))
        .await
        .assert_forbidden();
    app.post(format!("/registers/{}/closure", second.id))
        .acting_as(&manager)
        .json(json!({ "counted_cash": "0" }))
        .await
        .assert_redirect();

    Ok(())
}

#[laravel::test]
async fn the_end_of_day_report_prints_for_open_and_closed_registers(app: Application) -> laravel::Result<()> {
    let (mut tenant, owner, product) = shop().await?;
    accept_cards(&tenant).await?;
    let other = member_with(&tenant, &[Permission::PosSell]).await?;
    let manager = member_with(&tenant, &[Permission::RegistersManage]).await?;

    app.post("/registers")
        .acting_as(&owner)
        .json(json!({ "opening_float": "50" }))
        .await
        .assert_redirect();
    for method in ["cash", "card"] {
        app.post("/pos/sales")
            .acting_as(&owner)
            .json(sale(&product, method))
            .await
            .assert_redirect();
    }
    let [register] = registers(&tenant).await?.try_into().unwrap();

    for locale in [Locale::Ar, Locale::En] {
        update!(tenant { locale }).await?;

        let response = app
            .get(format!("/registers/{}/pdf", register.id))
            .acting_as(&owner)
            .await;
        response
            .assert_ok()
            .assert_header("content-type", "application/pdf")
            .assert_header(
                "content-disposition",
                &format!("inline; filename=\"register-{}.pdf\"", register.id),
            );
        assert!(response.text().starts_with("%PDF"), "open {locale:?}");
    }

    app.post(format!("/registers/{}/closure", register.id))
        .acting_as(&owner)
        .json(json!({ "counted_cash": "74", "note": "Short by a coin" }))
        .await
        .assert_redirect();

    for locale in [Locale::Ar, Locale::En] {
        update!(tenant { locale }).await?;

        let response = app
            .get(format!("/registers/{}/pdf", register.id))
            .acting_as(&manager)
            .await;
        response.assert_ok();
        assert!(response.text().starts_with("%PDF"), "closed {locale:?}");
    }

    app.get(format!("/registers/{}/pdf", register.id))
        .acting_as(&other)
        .await
        .assert_forbidden();

    Ok(())
}
