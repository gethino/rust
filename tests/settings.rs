use app::models::{OWNER, Permission};
use app::testing::{member_of_new_tenant, member_with};
use laravel::testing::prelude::*;

#[laravel::test]
async fn settings_opens_the_first_section_the_member_may_use(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    app.get("/settings")
        .acting_as(&owner)
        .await
        .assert_redirect_to("/settings/company");

    let products = member_with(&tenant, &[Permission::ProductsManage]).await?;
    app.get("/settings")
        .acting_as(&products)
        .await
        .assert_redirect_to("/settings/units");

    let people = member_with(&tenant, &[Permission::TenantManageMembersRoles]).await?;
    app.get("/settings")
        .acting_as(&people)
        .await
        .assert_redirect_to("/settings/members");

    let nobody = member_with(&tenant, &[Permission::InvoicesView]).await?;
    app.get("/settings").acting_as(&nobody).await.assert_forbidden();

    Ok(())
}
