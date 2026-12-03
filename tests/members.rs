use app::models::{OWNER, Role, Tenant, TenantUser, User};
use app::testing::{join, member_of_new_tenant};
use laravel::testing::prelude::*;

async fn role(tenant: &Tenant, name: &str) -> laravel::Result<Role> {
    Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(name))
        .first_or_fail()
        .await
}

#[laravel::test]
async fn managers_see_members_and_staff_do_not(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let staff = User::factory().create().await?;
    join(&tenant, &staff, "Staff").await?;

    app.get("/settings/members")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("settings/Members")
        .has_count("members", 2)
        .equals("canManageOwners", true);

    app.get("/settings/members").acting_as(&staff).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn owners_change_member_roles(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let user = User::factory().create().await?;
    let membership = join(&tenant, &user, "Staff").await?;
    let accountant = role(&tenant, "Accountant").await?;

    app.put(format!("/settings/members/{}", membership.id))
        .acting_as(&owner)
        .form([("role_id", accountant.id.to_string())])
        .await
        .assert_redirect();

    assert_eq!(TenantUser::find_or_fail(membership.id).await?.role_id, accountant.id);

    Ok(())
}

#[laravel::test]
async fn the_last_owner_cannot_be_demoted_or_removed(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let membership = TenantUser::query()
        .filter(TenantUser::user_id.eq(owner.id))
        .first_or_fail()
        .await?;
    let staff = role(&tenant, "Staff").await?;

    app.put(format!("/settings/members/{}", membership.id))
        .acting_as(&owner)
        .form([("role_id", staff.id.to_string())])
        .await
        .assert_invalid(&["role_id"]);

    app.delete(format!("/settings/members/{}", membership.id))
        .acting_as(&owner)
        .await
        .assert_forbidden();

    let second = User::factory().create().await?;
    join(&tenant, &second, OWNER).await?;

    app.delete(format!("/settings/members/{}", membership.id))
        .acting_as(&second)
        .await
        .assert_redirect();
    app.assert_model_missing(&membership).await;

    Ok(())
}

#[laravel::test]
async fn non_owner_managers_cannot_touch_owners(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let owner_membership = TenantUser::query()
        .filter(TenantUser::user_id.eq(owner.id))
        .first_or_fail()
        .await?;

    let mut manager_role = role(&tenant, "Staff").await?;
    laravel::model::update!(manager_role {
        permissions: laravel::db::Json(vec![app::models::Permission::TenantManageMembersRoles]),
    })
    .await?;
    let manager = User::factory().create().await?;
    join(&tenant, &manager, "Staff").await?;
    let owner_role = role(&tenant, OWNER).await?;
    let staff = User::factory().create().await?;
    let staff_membership = join(&tenant, &staff, "Accountant").await?;

    app.delete(format!("/settings/members/{}", owner_membership.id))
        .acting_as(&manager)
        .await
        .assert_forbidden();

    app.put(format!("/settings/members/{}", staff_membership.id))
        .acting_as(&manager)
        .form([("role_id", owner_role.id.to_string())])
        .await
        .assert_invalid(&["role_id"]);

    Ok(())
}

#[laravel::test]
async fn members_of_another_tenant_are_not_found(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;
    let (_, stranger) = member_of_new_tenant(OWNER).await?;
    let foreign = TenantUser::query()
        .filter(TenantUser::user_id.eq(stranger.id))
        .first_or_fail()
        .await?;

    app.delete(format!("/settings/members/{}", foreign.id))
        .acting_as(&owner)
        .await
        .assert_not_found();

    Ok(())
}
