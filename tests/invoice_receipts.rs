use app::models::{OWNER, Permission};
use app::testing::{final_invoice, member_of_new_tenant, member_with};
use laravel::testing::prelude::*;

#[laravel::test]
async fn every_company_gets_an_80mm_receipt_page_without_uploading_a_layout(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;

    let response = app
        .get(format!("/invoices/{}/receipt", invoice.id))
        .acting_as(&owner)
        .await;

    response
        .assert_ok()
        .assert_header("content-type", "text/html; charset=utf-8");
    let page = response.text();
    assert!(page.contains("size: 80mm auto"), "{page}");
    assert!(page.contains(invoice.number()), "{page}");
    assert!(page.contains("5.000"), "{page}");

    Ok(())
}

#[laravel::test]
async fn receipts_need_permission_to_view_invoices(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    let outsider = member_with(&tenant, &[Permission::ProductsView]).await?;

    app.get(format!("/invoices/{}/receipt", invoice.id))
        .acting_as(&outsider)
        .await
        .assert_forbidden();

    Ok(())
}
