use app::models::{Customer, Expense, OWNER, Product, User};
use app::testing::{final_invoice, in_tenant, join, member_of_new_tenant, proforma};
use laravel::model::create;
use laravel::testing::prelude::*;
use serde_json::Value;

async fn aiman(tenant: &app::models::Tenant, role: &str) -> laravel::Result<User> {
    let user = create!(User::factory() { name: "Aiman Cashier", username: "aiman" }).await?;
    join(tenant, &user, role).await?;

    Ok(user)
}

#[laravel::test]
async fn typing_a_name_finds_the_invoices_that_person_created(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let aiman = aiman(&tenant, "Staff").await?;
    final_invoice(&tenant, &owner, 10_000).await?;
    let his = proforma(&tenant, &aiman, 20_000).await?;

    app.get("/invoices?q=aiman")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 1)
        .equals("invoices.data.0.id", his.id);
    app.get("/invoices?q=CASHIER")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 1);
    app.get("/invoices")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 2);

    let stranger = create!(User::factory() { name: "Aiman Stranger", username: "stranger" }).await?;
    app.get(format!("/invoices?q={}", stranger.username))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("invoices.data", 0);

    Ok(())
}

#[laravel::test]
async fn typing_a_name_finds_the_expenses_that_person_recorded(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let aiman = aiman(&tenant, "Staff").await?;
    in_tenant(
        &tenant,
        || create!(Expense::factory() { title: "Tape", created_by_user_id: aiman.id }),
    )
    .await?;
    in_tenant(
        &tenant,
        || create!(Expense::factory() { title: "Rent", created_by_user_id: owner.id }),
    )
    .await?;

    app.get("/expenses?q=aiman")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("expenses.data", 1)
        .equals("expenses.data.0.title", "Tape");

    Ok(())
}

#[laravel::test]
async fn the_global_search_finds_a_persons_work_too(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let aiman = aiman(&tenant, "Staff").await?;
    final_invoice(&tenant, &owner, 10_000).await?;
    let his = proforma(&tenant, &aiman, 20_000).await?;
    in_tenant(
        &tenant,
        || create!(Expense::factory() { title: "Tape", created_by_user_id: aiman.id }),
    )
    .await?;

    let found: Value = app.get("/search?q=aiman").acting_as(&owner).await.json();
    assert_eq!(found["invoices"].as_array().unwrap().len(), 1);
    assert_eq!(found["invoices"][0]["id"], his.id);
    assert_eq!(found["expenses"][0]["title"], "Tape");

    Ok(())
}

#[laravel::test]
async fn customers_and_products_are_found_through_the_activity_log(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let aiman = aiman(&tenant, OWNER).await?;
    in_tenant(&tenant, || Customer::factory().create()).await?;
    in_tenant(&tenant, || create!(Product::factory() { name: "Grout" })).await?;

    app.post("/customers")
        .acting_as(&aiman)
        .form([("kind", "person"), ("name", "Omar"), ("phone", "0912345678")])
        .await
        .assert_redirect();
    app.post("/products")
        .acting_as(&aiman)
        .form([
            ("name", "Ceramic tiles"),
            ("product_type", "product"),
            ("unit_id", "1"),
            ("default_price", "12.5"),
            ("is_active", "1"),
        ])
        .await
        .assert_redirect();

    app.get("/customers?q=aiman")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("customers.data", 1)
        .equals("customers.data.0.name", "Omar");
    app.get("/products?q=aiman")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("products.data", 1)
        .equals("products.data.0.name", "Ceramic tiles");

    let found: Value = app.get("/search?q=aiman").acting_as(&owner).await.json();
    assert_eq!(found["customers"].as_array().unwrap().len(), 1);
    assert_eq!(found["products"][0]["title"], "Ceramic tiles");

    Ok(())
}
