use app::actions::registers;
use app::models::{
    Customer, Invoice, InvoiceStatus, Module, OWNER, Payment, PaymentMethod, Permission, Product, Tenant,
};
use app::testing::{enable_module, in_tenant, member, member_of_new_tenant, member_with};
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
    let cashier = member(&tenant, &owner).await?;
    in_tenant(&tenant, || registers::open(&cashier, 0)).await?;

    Ok((tenant, owner, product))
}

fn sale(product: &Product, method: &str) -> serde_json::Value {
    json!({ "method": method, "items": [{ "product_id": product.id, "quantity": "2" }] })
}

#[laravel::test]
async fn a_sale_is_a_paid_invoice_for_the_walk_in_customer(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "cash"))
        .await
        .assert_redirect_to("/pos");

    let invoice = in_tenant(&tenant, || Invoice::query().first_or_fail()).await?;
    assert_eq!(
        (invoice.status, invoice.total_amount, invoice.amount_paid),
        (InvoiceStatus::Paid, 25_000, 25_000)
    );
    assert!(invoice.invoice_number.is_some());

    let customer = in_tenant(&tenant, || Customer::find_or_fail(invoice.customer_id)).await?;
    assert!(customer.is_walk_in);

    let payment = in_tenant(&tenant, || Payment::query().first_or_fail()).await?;
    assert_eq!((payment.method, payment.amount), (PaymentMethod::Cash, 25_000));

    Ok(())
}

#[laravel::test]
async fn prices_default_to_the_product_and_a_named_customer_can_be_billed(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(json!({
            "customer_id": customer.id,
            "method": "cash",
            "items": [{ "product_id": product.id, "quantity": "1" }],
        }))
        .await
        .assert_redirect();

    let invoice = in_tenant(&tenant, || Invoice::query().first_or_fail()).await?;
    assert_eq!((invoice.customer_id, invoice.total_amount), (customer.id, 12_500));

    Ok(())
}

#[laravel::test]
async fn a_price_set_at_the_counter_replaces_the_product_price(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(json!({
            "method": "cash",
            "items": [{ "product_id": product.id, "quantity": "2", "unit_price": "10.250" }],
        }))
        .await
        .assert_redirect();

    let invoice = in_tenant(&tenant, || Invoice::query().first_or_fail()).await?;
    assert_eq!(invoice.total_amount, 20_500);

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(json!({
            "method": "cash",
            "items": [{ "product_id": product.id, "quantity": "1", "unit_price": "-1" }],
        }))
        .await
        .assert_invalid(&["items.0.unit_price"]);

    Ok(())
}

#[laravel::test]
async fn the_walk_in_customer_is_created_once(app: Application) -> laravel::Result<()> {
    let (tenant, owner, _) = shop().await?;

    for _ in 0..2 {
        app.get("/pos")
            .acting_as(&owner)
            .await
            .assert_ok()
            .assert_inertia()
            .component("pos/Index")
            .has_count("products", 1);
    }

    let walk_ins = in_tenant(&tenant, || {
        Customer::query().filter(Customer::is_walk_in.eq(true)).count()
    })
    .await?;
    assert_eq!(walk_ins, 1);

    Ok(())
}

#[laravel::test]
async fn only_enabled_payment_methods_are_accepted(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;

    app.get("/pos")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("payment_methods", 1)
        .equals("payment_methods.0", "cash");

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "card"))
        .await
        .assert_invalid(&["method"]);
    assert_eq!(in_tenant(&tenant, || Invoice::query().count()).await?, 0);

    let mut tenant = tenant;
    update!(tenant {
        pos_payment_methods: Json(vec![PaymentMethod::Card])
    })
    .await?;
    app.post("/pos/sales")
        .acting_as(&owner)
        .json(sale(&product, "card"))
        .await
        .assert_redirect();

    Ok(())
}

#[laravel::test]
async fn owners_choose_the_extra_payment_methods(app: Application) -> laravel::Result<()> {
    let (tenant, owner, _) = shop().await?;

    app.put("/settings/modules")
        .acting_as(&owner)
        .form([
            ("modules[]", "pos"),
            ("pos_payment_methods[]", "card"),
            ("pos_payment_methods[]", "cheque"),
        ])
        .await
        .assert_redirect();

    let tenant = Tenant::find_or_fail(tenant.id).await?;
    assert_eq!(
        tenant.pos_methods(),
        [PaymentMethod::Cash, PaymentMethod::Card, PaymentMethod::Cheque]
    );

    Ok(())
}

#[laravel::test]
async fn a_sale_needs_the_module_and_every_permission_it_uses(app: Application) -> laravel::Result<()> {
    let (tenant, owner, product) = shop().await?;
    let seller_only = member_with(&tenant, &[Permission::PosSell]).await?;
    let cashier = member_with(
        &tenant,
        &[
            Permission::PosSell,
            Permission::InvoicesCreateEdit,
            Permission::InvoicesFinalize,
            Permission::PaymentsRecord,
        ],
    )
    .await?;

    app.get("/pos").acting_as(&seller_only).await.assert_forbidden();
    app.post("/pos/sales")
        .acting_as(&seller_only)
        .json(sale(&product, "cash"))
        .await
        .assert_forbidden();
    app.get("/pos").acting_as(&cashier).await.assert_ok();

    let mut tenant = Tenant::find_or_fail(tenant.id).await?;
    update!(tenant {
        modules_enabled: Json(Vec::new())
    })
    .await?;
    app.get("/pos").acting_as(&owner).await.assert_forbidden();
    assert_eq!(in_tenant(&tenant, || Invoice::query().count()).await?, 0);

    Ok(())
}

#[laravel::test]
async fn a_sale_needs_items_that_exist(app: Application) -> laravel::Result<()> {
    let (_, owner, product) = shop().await?;

    app.post("/pos/sales")
        .acting_as(&owner)
        .json(json!({ "method": "cash", "items": [] }))
        .await
        .assert_invalid(&["items"]);
    app.post("/pos/sales")
        .acting_as(&owner)
        .json(json!({ "method": "cash", "items": [{ "product_id": product.id + 99, "quantity": "1" }] }))
        .await
        .assert_invalid(&["items.0.product_id"]);
    app.post("/pos/sales")
        .acting_as(&owner)
        .json(json!({ "method": "cash", "items": [{ "product_id": product.id, "quantity": "0" }] }))
        .await
        .assert_invalid(&["items.0.quantity"]);

    Ok(())
}
