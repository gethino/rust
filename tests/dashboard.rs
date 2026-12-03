use app::models::{Customer, OWNER, Permission, Product};
use app::testing::{final_invoice, in_tenant, member_of_new_tenant, member_with, proforma};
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
        .equals("products", serde_json::Value::Null)
        .equals("invoices", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn the_dashboard_sums_this_months_sales_and_whats_owed(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let paid = final_invoice(&tenant, &owner, 30_000).await?;
    let unpaid = final_invoice(&tenant, &owner, 20_000).await?;
    let draft = proforma(&tenant, &owner, 99_000).await?;
    for (invoice, amount) in [(&paid, "30"), (&unpaid, "5")] {
        app.post(format!("/invoices/{}/payments", invoice.id))
            .acting_as(&owner)
            .json(json!({ "amount": amount, "paid_at": laravel::time::today(), "method": "cash" }))
            .await
            .assert_redirect();
    }
    let customer = in_tenant(&tenant, || Customer::find_or_fail(draft.customer_id)).await?;
    app.post("/invoices")
        .acting_as(&owner)
        .json(json!({
            "customer_id": customer.id,
            "issue_date": "2020-01-15",
            "items": [{ "description": "Old", "scale": "piece", "quantity": "1", "unit_price": "1" }],
        }))
        .await
        .assert_redirect();

    let this_month = laravel::time::today().strftime("%Y-%m").to_string();
    app.get("/")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("invoices.invoiced_month", 50_000)
        .equals("invoices.outstanding", 15_000)
        .equals("invoices.collected_month", 35_000)
        .has_count("invoices.monthly", 6)
        .equals("invoices.monthly.5", json!({ "month": this_month, "total": 50_000 }))
        .equals("invoices.monthly.0.total", 0)
        .has_count("invoices.recent", 4)
        .equals("invoices.recent.3.issue_date", "2020-01-15");

    let clerk = member_with(&tenant, &[Permission::InvoicesView]).await?;
    app.get("/")
        .acting_as(&clerk)
        .await
        .assert_inertia()
        .equals("invoices.invoiced_month", 50_000)
        .equals("invoices.collected_month", 0);

    Ok(())
}
