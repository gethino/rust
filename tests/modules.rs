use app::models::{Module, OWNER, Permission, Tenant, User};
use app::testing::{enable_module, final_invoice, member_of_new_tenant, member_with, proforma};
use laravel::model::update;
use laravel::testing::prelude::*;

async fn reload(tenant: &Tenant) -> laravel::Result<Tenant> {
    Tenant::find_or_fail(tenant.id).await
}

async fn make_available(tenant: &Tenant, modules: &[Module]) -> laravel::Result<()> {
    let mut tenant = tenant.clone();
    update!(tenant {
        modules_available: laravel::db::Json(modules.to_vec())
    })
    .await?;

    Ok(())
}

#[laravel::test]
async fn super_admins_choose_the_modules_a_company_may_use(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, _) = member_of_new_tenant(OWNER).await?;

    app.put(format!("/admin/companies/{}", tenant.id))
        .acting_as(&admin)
        .form([("name", "Acme"), ("locale", "en"), ("modules[]", "invoice_kanban")])
        .await
        .assert_redirect();

    let tenant = reload(&tenant).await?;
    assert_eq!(*tenant.modules_available, [Module::InvoiceKanban]);
    assert!(!tenant.has(Module::InvoiceKanban), "available is not enabled");

    app.put(format!("/admin/companies/{}", tenant.id))
        .acting_as(&admin)
        .form([("name", "Acme"), ("locale", "en")])
        .await
        .assert_redirect();

    assert!(reload(&tenant).await?.modules_available.is_empty());

    Ok(())
}

#[laravel::test]
async fn owners_turn_on_only_the_modules_made_available(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/settings/modules")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("settings/Modules")
        .has_count("modules", 0);

    app.put("/settings/modules")
        .acting_as(&owner)
        .form([("modules[]", "invoice_kanban")])
        .await
        .assert_redirect();
    assert!(reload(&tenant).await?.modules_enabled.is_empty());

    make_available(&tenant, &[Module::InvoiceKanban]).await?;
    app.put("/settings/modules")
        .acting_as(&owner)
        .form([("modules[]", "invoice_kanban")])
        .await
        .assert_redirect();
    assert!(reload(&tenant).await?.has(Module::InvoiceKanban));

    app.put("/settings/modules")
        .acting_as(&owner)
        .form([("name", "nothing")])
        .await
        .assert_redirect();
    assert!(!reload(&tenant).await?.has(Module::InvoiceKanban));

    Ok(())
}

#[laravel::test]
async fn only_members_allowed_to_manage_modules_can_change_them(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let accountant = member_with(&tenant, &[Permission::TenantManageSettings]).await?;

    app.get("/settings/modules")
        .acting_as(&accountant)
        .await
        .assert_forbidden();
    app.put("/settings/modules")
        .acting_as(&accountant)
        .form([("modules[]", "invoice_kanban")])
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn a_module_gives_its_permissions_only_while_it_is_active(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/settings/roles/create")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("permissions", Permission::ALL.len() - 2);

    enable_module(&tenant, Module::InvoiceKanban).await?;
    app.get("/settings/roles/create")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("permissions", Permission::ALL.len() - 1);

    Ok(())
}

#[laravel::test]
async fn the_invoice_board_needs_its_module_and_its_permission(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let viewer = member_with(&tenant, &[Permission::InvoicesView]).await?;
    let boarder = member_with(&tenant, &[Permission::InvoicesView, Permission::InvoicesBoard]).await?;

    app.get("/invoices/board").acting_as(&owner).await.assert_forbidden();

    make_available(&tenant, &[Module::InvoiceKanban]).await?;
    app.get("/invoices/board").acting_as(&owner).await.assert_forbidden();

    enable_module(&tenant, Module::InvoiceKanban).await?;
    app.get("/invoices/board")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("invoices/Board");
    app.get("/invoices/board").acting_as(&boarder).await.assert_ok();
    app.get("/invoices/board").acting_as(&viewer).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_board_groups_invoices_by_status(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    enable_module(&tenant, Module::InvoiceKanban).await?;
    proforma(&tenant, &owner, 10_000).await?;
    proforma(&tenant, &owner, 20_000).await?;
    final_invoice(&tenant, &owner, 30_000).await?;

    app.get("/invoices/board")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("columns", 4)
        .equals("columns.0.status", "proforma")
        .equals("columns.0.total", 2)
        .has_count("columns.0.invoices", 2)
        .equals("columns.1.status", "final")
        .has_count("columns.1.invoices", 1)
        .has_count("columns.2.invoices", 0)
        .has_count("columns.3.invoices", 0);

    Ok(())
}

#[laravel::test]
async fn the_invoice_list_offers_the_board_only_when_it_is_active(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/invoices")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("can_board", false);

    enable_module(&tenant, Module::InvoiceKanban).await?;
    app.get("/invoices")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("can_board", true);

    Ok(())
}
