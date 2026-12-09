use app::models::{OWNER, TenantUser};
use app::testing::member_of_new_tenant;
use laravel::db;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_are_sent_to_login(app: Application) {
    app.get("/dashboard").await.assert_redirect_to("/login");
}

#[laravel::test]
async fn members_see_their_tenant_dashboard(app: Application) -> laravel::Result<()> {
    let (tenant, user) = member_of_new_tenant(OWNER).await?;

    app.get("/dashboard")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("Dashboard")
        .equals("tenant.name", "Acme")
        .equals("locale", "ar");

    let tables = db::query!(
        db::connection(&tenant.connection_name())?,
        "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table' AND name IN ('customers', 'products', 'invoices')"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(tables, Some(3));

    Ok(())
}

#[laravel::test]
async fn users_without_a_tenant_are_forbidden(app: Application) -> laravel::Result<()> {
    let user = app::models::User::factory().create().await?;

    app.get("/dashboard").acting_as(&user).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn members_switch_only_to_their_own_tenants(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;
    let (second, _) = member_of_new_tenant(OWNER).await?;

    app.put("/current-tenant")
        .acting_as(&user)
        .form([("tenant_id", second.id.to_string())])
        .await
        .assert_not_found();

    app::testing::join(&second, &user, "Staff").await?;

    let response = app
        .put("/current-tenant")
        .acting_as(&user)
        .form([("tenant_id", second.id.to_string())])
        .await;
    response.assert_redirect_to("/dashboard");

    app.get("/dashboard")
        .acting_as(&user)
        .with_cookies_from(&response)
        .await
        .assert_inertia()
        .equals("tenant.id", second.id);

    assert_eq!(
        TenantUser::query()
            .filter(TenantUser::user_id.eq(user.id))
            .count()
            .await?,
        2
    );

    Ok(())
}
