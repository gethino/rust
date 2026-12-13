use app::mail::Invitation;
use app::models::{Role, Tenant, TenantInvitation};
use laravel::db;
use laravel::mail;
use laravel::testing::prelude::*;

#[laravel::test]
async fn tenant_create_seeds_roles_a_database_and_an_owner_invitation(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();

    app.command("tenant:create Acme acme owner@example.com")
        .await
        .assert_successful()
        .assert_output_contains("/invitations/");

    let tenant = Tenant::query().filter(Tenant::slug.eq("acme")).first_or_fail().await?;
    let roles: Vec<String> = Role::query()
        .filter(Role::tenant_id.eq(tenant.id))
        .order_by(Role::id)
        .get()
        .await?
        .into_iter()
        .map(|role| role.name)
        .collect();
    assert_eq!(roles, ["Owner", "Accountant", "Staff"]);

    let migrated = db::query!(
        db::connection(&tenant.connection_name())?,
        "SELECT COUNT(*) FROM migrations"
    )
    .scalar::<i64>()
    .await?;
    assert_eq!(migrated, Some(app::tenant_migrations::COUNT));

    let invitation = TenantInvitation::query()
        .filter(TenantInvitation::tenant_id.eq(tenant.id))
        .first_or_fail()
        .await?;
    assert_eq!(invitation.email, "owner@example.com");
    mail.assert_queued_where::<Invitation>(|queued| queued.has_to("owner@example.com"));

    Ok(())
}

#[laravel::test]
async fn tenants_migrate_reports_every_tenant(app: Application) -> laravel::Result<()> {
    let _mail = mail::fake();
    app.command("tenant:create Acme acme owner@example.com")
        .await
        .assert_successful();

    app.command("tenants:migrate")
        .await
        .assert_successful()
        .assert_output_contains("acme");

    Ok(())
}
