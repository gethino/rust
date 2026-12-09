use app::models::OWNER;
use app::models::{Customer, Permission};
use app::testing::{final_invoice, in_tenant, member_of_new_tenant, member_with};
use laravel::testing::prelude::*;
use serde_json::Value;

#[laravel::test]
async fn search_finds_what_the_member_may_view(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 30_000).await?;
    let number = invoice.invoice_number.clone().unwrap();
    let customer = in_tenant(&tenant, || Customer::query().first_or_fail()).await?;

    let found = app.get(format!("/search?q={number}")).acting_as(&owner).await;
    found.assert_ok();
    let found: Value = found.json();
    assert_eq!(found["invoices"][0]["id"], invoice.id);
    assert_eq!(found["invoices"][0]["href"], format!("/invoices/{}", invoice.id));

    let name = customer.name.split_whitespace().next().unwrap().to_owned();
    let found: Value = app.get(format!("/search?q={name}")).acting_as(&owner).await.json();
    assert_eq!(found["customers"][0]["id"], customer.id);

    let found: Value = app.get("/search?q=a").acting_as(&owner).await.json();
    assert_eq!(found["invoices"], json!([]));

    let viewer = member_with(&tenant, &[Permission::CustomersView]).await?;
    let found: Value = app.get(format!("/search?q={number}")).acting_as(&viewer).await.json();
    assert_eq!(found["invoices"], json!([]));

    Ok(())
}
