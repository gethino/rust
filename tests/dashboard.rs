use app::models::{Customer, OWNER, Product};
use app::testing::{in_tenant, member_of_new_tenant, member_with};
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_dashboard_counts_active_customers_and_products(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || async {
        Customer::factory().count(2).create().await?;
        Customer::factory().archived().create().await?;
        Product::factory().create().await?;
        Product::factory().inactive().create().await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    app.get("/")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("Dashboard")
        .equals("customers", 2)
        .equals("products", 1);

    Ok(())
}

#[laravel::test]
async fn the_dashboard_hides_counts_a_member_may_not_view(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let member = member_with(&tenant, &[]).await?;

    app.get("/")
        .acting_as(&member)
        .await
        .assert_inertia()
        .equals("customers", serde_json::Value::Null)
        .equals("products", serde_json::Value::Null);

    Ok(())
}
