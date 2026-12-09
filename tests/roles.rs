use app::models::{OWNER, Permission, Role, Tenant, User};
use app::testing::{join, member_of_new_tenant};
use laravel::testing::prelude::*;

async fn role(tenant: &Tenant, name: &str) -> laravel::Result<Role> {
    Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(name))
        .first_or_fail()
        .await
}

#[laravel::test]
async fn owners_create_custom_roles(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/settings/roles/create")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("settings/roles/Form")
        .has_count("permissions", Permission::ALL.len() - 1);

    app.post("/settings/roles")
        .acting_as(&owner)
        .json(json!({ "name": "Cashier", "permissions": ["payments.record", "invoices.view", "payments.record"] }))
        .await
        .assert_redirect();

    let cashier = role(&tenant, "Cashier").await?;
    assert_eq!(
        *cashier.permissions,
        [Permission::InvoicesView, Permission::PaymentsRecord]
    );
    assert!(!cashier.is_system);

    app.post("/settings/roles")
        .acting_as(&owner)
        .json(json!({ "name": "Cashier" }))
        .await
        .assert_invalid(&["name"]);

    app.post("/settings/roles")
        .acting_as(&owner)
        .json(json!({ "name": "Bad", "permissions": ["root.everything"] }))
        .await
        .assert_invalid(&["permissions.0"]);

    Ok(())
}

#[laravel::test]
async fn the_owner_role_is_locked_and_system_roles_keep_their_names(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let owner_role = role(&tenant, OWNER).await?;
    let staff = role(&tenant, "Staff").await?;

    app.put(format!("/settings/roles/{}", owner_role.id))
        .acting_as(&owner)
        .json(json!({ "name": "Boss", "permissions": [] }))
        .await
        .assert_forbidden();

    app.put(format!("/settings/roles/{}", staff.id))
        .acting_as(&owner)
        .json(json!({ "name": "Renamed", "permissions": ["customers.view"] }))
        .await
        .assert_redirect();

    let staff = Role::find_or_fail(staff.id).await?;
    assert_eq!(staff.name, "Staff");
    assert_eq!(*staff.permissions, [Permission::CustomersView]);

    app.delete(format!("/settings/roles/{}", staff.id))
        .acting_as(&owner)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn roles_in_use_cannot_be_deleted(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/settings/roles")
        .acting_as(&owner)
        .json(json!({ "name": "Cashier", "permissions": [] }))
        .await
        .assert_redirect();
    let cashier = role(&tenant, "Cashier").await?;

    let user = User::factory().create().await?;
    join(&tenant, &user, "Cashier").await?;

    app.delete(format!("/settings/roles/{}", cashier.id))
        .acting_as(&owner)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn unused_custom_roles_can_be_deleted(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/settings/roles")
        .acting_as(&owner)
        .json(json!({ "name": "Cashier", "permissions": [] }))
        .await
        .assert_redirect();
    let cashier = role(&tenant, "Cashier").await?;

    app.delete(format!("/settings/roles/{}", cashier.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/settings/roles");
    app.assert_model_missing(&cashier).await;

    Ok(())
}

#[laravel::test]
async fn other_tenants_roles_are_not_found_and_staff_are_forbidden(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (other, _) = member_of_new_tenant(OWNER).await?;
    let foreign = role(&other, "Staff").await?;

    app.get(format!("/settings/roles/{}/edit", foreign.id))
        .acting_as(&owner)
        .await
        .assert_not_found();

    let staff = User::factory().create().await?;
    join(&tenant, &staff, "Staff").await?;
    app.get("/settings/roles").acting_as(&staff).await.assert_forbidden();

    Ok(())
}
