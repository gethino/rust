use laravel::console::{Console, command};
use laravel::container::Inject;

use crate::actions;
use crate::activity;
use crate::models::{Locale, Role, Tenant};
use crate::services::tenant_databases::TenantDatabases;

/// Create a business with its own database, and invite its first owner.
#[command("tenant:create")]
async fn create_tenant(
    /// The business's display name.
    name: String,
    /// A unique, URL-safe identifier, such as `acme`.
    slug: String,
    /// The email address of the first owner.
    owner_email: String,
    /// Use English instead of Arabic.
    #[arg(long)]
    english: bool,
    databases: Inject<TenantDatabases>,
    console: &mut Console,
) -> laravel::Result<()> {
    let locale = if english { Locale::En } else { Locale::Ar };
    let tenant = actions::tenants::create(&databases, &name, &slug, locale).await?;

    let owner = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(crate::models::OWNER))
        .first_or_fail()
        .await?;
    let invitation = actions::tenants::invite(&tenant, &owner, &owner_email.to_lowercase(), None).await?;

    console.success(format!("Created `{}` (#{}).", tenant.name, tenant.id));
    console.line(format!("Owner invitation for {owner_email}:"));
    console.line(invitation.url()?);

    Ok(())
}

/// Create a member's account in a business without an invitation, with a generated one-time password.
#[command("tenant:add-member")]
async fn add_member(
    /// The business's slug.
    slug: String,
    /// The person's display name.
    name: String,
    /// The username they sign in with.
    username: String,
    /// Their email address.
    email: String,
    /// The role to give them: Owner, Accountant or Staff.
    #[arg(long, default_value = "Staff")]
    role: String,
    console: &mut Console,
) -> laravel::Result<()> {
    let tenant = Tenant::query().filter(Tenant::slug.eq(&slug)).first_or_fail().await?;
    let role = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(&role))
        .first_or_fail()
        .await?;
    let email = email.to_lowercase();

    let (user, generated) =
        actions::tenants::add_member(&tenant, &role, &name, &username.to_lowercase(), &email, None).await?;
    activity::log_for(
        None,
        Some(tenant.id),
        "member.added",
        Some(("member", user.id, &email)),
        Some(&role.name),
    )
    .await;

    console.success(format!(
        "Added {email} to `{}` as {} (username {}).",
        tenant.name, role.name, user.username
    ));
    match generated {
        Some(password) => console.line(format!("One-time password: {password}")),
        None => console.line("They already had an account, which keeps its own password."),
    }

    Ok(())
}

/// Run pending migrations on every tenant database.
#[command("tenants:migrate")]
async fn migrate_tenants(databases: Inject<TenantDatabases>, console: &mut Console) -> laravel::Result<()> {
    for tenant in Tenant::query().order_by(Tenant::id).get().await? {
        databases.connect(&tenant).await?;

        console.line(format!("{} (#{}) is up to date.", tenant.slug, tenant.id));
    }

    Ok(())
}
