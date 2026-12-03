use std::sync::atomic::{AtomicUsize, Ordering};

use laravel::Application;
use laravel::foundation::ApplicationBuilder;
use laravel::model::create;

use crate::actions;
use crate::models::{Locale, Permission, Role, Tenant, TenantUser, User};
use crate::services::tenant_databases::TenantDatabases;

/// Create a fresh application for tests, reading `.env.testing` or `.env` with the overrides below.
pub fn create() -> Application {
    configure().create()
}

pub fn configure() -> ApplicationBuilder {
    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("APP_ENV", "testing"),
            ("APP_DEBUG", "true"),
            ("BCRYPT_ROUNDS", "4"),
            ("BROADCAST_CONNECTION", "discard"),
            ("CACHE_STORE", "memory"),
            ("FEATURE_STORE", "memory"),
            ("INERTIA_SSR", "false"),
            ("MAIL_MAILER", "log"),
            ("OTEL_SDK_DISABLED", "true"),
            ("QUEUE_CONNECTION", "sync"),
            ("SEARCH_ENGINE", "database"),
            ("SESSION_DRIVER", "memory"),
            ("SMS_SENDER", "log"),
            ("WORKFLOW_STORE", "memory"),
        ])
        .with_env("TENANT_DATABASE_PATH", tenant_database_directory())
        .refresh_database()
}

/// Tenant IDs repeat across parallel test databases, so each test app gets its own tenant files...
fn tenant_database_directory() -> String {
    static NEXT: AtomicUsize = AtomicUsize::new(0);

    std::env::temp_dir()
        .join(format!(
            "tenants-{}-{}",
            std::process::id(),
            NEXT.fetch_add(1, Ordering::Relaxed)
        ))
        .display()
        .to_string()
}

/// Create a tenant through the real signup action, with a member holding `role` (such as `OWNER`).
pub async fn member_of_new_tenant(role: &str) -> laravel::Result<(Tenant, User)> {
    let databases = laravel::resolve::<TenantDatabases>().await?;
    let tenant = actions::tenants::create(
        &databases,
        "Acme",
        &format!("acme-{}", laravel::str::random(12).to_lowercase()),
        Locale::Ar,
    )
    .await?;
    let user = User::factory().create().await?;
    join(&tenant, &user, role).await?;

    Ok((tenant, user))
}

pub async fn join(tenant: &Tenant, user: &User, role: &str) -> laravel::Result<TenantUser> {
    let role = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(role))
        .first_or_fail()
        .await?;

    create!(TenantUser {
        tenant_id: tenant.id,
        user_id: user.id,
        role_id: role.id
    })
    .await
}

/// Run `work` against the tenant's own database, as a request inside that tenant would.
/// It's a closure because a query builder picks its connection when it is built.
pub async fn in_tenant<F: IntoFuture>(tenant: &Tenant, work: impl FnOnce() -> F) -> F::Output {
    laravel::db::using_connection(tenant.connection_name(), async { work().await }).await
}

/// Join a new user to the tenant under a fresh custom role holding exactly `permissions`.
pub async fn member_with(tenant: &Tenant, permissions: &[Permission]) -> laravel::Result<User> {
    let role = create!(Role {
        tenant_id: tenant.id,
        name: format!("Custom {}", laravel::str::random(8)),
        permissions: laravel::db::Json(permissions.to_vec()),
    })
    .await?;
    let user = User::factory().create().await?;
    join(tenant, &user, &role.name).await?;

    Ok(user)
}
