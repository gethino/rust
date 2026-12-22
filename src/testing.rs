use std::sync::atomic::{AtomicUsize, Ordering};

use laravel::Application;
use laravel::foundation::ApplicationBuilder;
use laravel::model::create;

use crate::actions;
use crate::actions::invoices::{Draft, Line};
use crate::models::{Customer, Invoice, Locale, Module, Permission, Role, Tenant, TenantUser, User};
use crate::services::tenant_databases::TenantDatabases;

/// Create a fresh application for tests, reading `.env.testing` or `.env` with the overrides below.
pub fn create() -> Application {
    configure().create()
}

pub fn configure() -> ApplicationBuilder {
    isolated().refresh_database()
}

/// An application whose databases commit, kept in files of its own, for work SQLite refuses inside the transaction
/// that every `refresh_database` connection runs in, such as `VACUUM INTO`. Run `migrate` first.
pub fn committing() -> Application {
    let central = temporary_directory("central");
    std::fs::create_dir_all(&central).expect("the temporary directory is writable");

    isolated()
        .with_env("DATABASE_URL", format!("sqlite://{central}/central.sqlite?mode=rwc"))
        .create()
}

fn isolated() -> ApplicationBuilder {
    crate::configure()
        .for_testing(env!("CARGO_MANIFEST_DIR"))
        .with_envs([
            ("APP_ENV", "testing"),
            // Each test builds its own in-memory database. File copies are handed from one test to the next, and under
            // load a copy's last writes can land while the next test claims it ("database is locked").
            ("DATABASE_URL", "sqlite::memory:"),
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
        .with_env("TENANT_DATABASE_PATH", temporary_directory("tenants"))
        .with_env("BACKUP_PATH", temporary_directory("backups"))
}

/// Tenant IDs repeat across parallel test databases, so each test app gets its own tenant files and backups...
fn temporary_directory(kind: &str) -> String {
    static NEXT: AtomicUsize = AtomicUsize::new(0);

    std::env::temp_dir()
        .join(format!(
            "{kind}-{}-{}",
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

/// Make `module` available to the tenant and turn it on, as the platform admin and then the owner would.
pub async fn enable_module(tenant: &Tenant, module: Module) -> laravel::Result<()> {
    let mut tenant = tenant.clone();
    laravel::model::update!(tenant {
        modules_available: laravel::db::Json(vec![module]),
        modules_enabled: laravel::db::Json(vec![module]),
    })
    .await?;

    Ok(())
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

/// A proforma billing a new customer `total` dirhams, created by `user` through the real action.
pub async fn proforma(tenant: &Tenant, user: &User, total: i64) -> laravel::Result<Invoice> {
    let member = member(tenant, user).await?;

    in_tenant(tenant, || async {
        let customer = Customer::factory().create().await?;
        let draft = Draft {
            customer_id: customer.id,
            issue_date: crate::support::dates::today(),
            due_date: None,
            discount: 0,
            notes: None,
            project_id: None,
            lines: vec![Line {
                product_id: None,
                description: "Goods".to_owned(),
                unit_id: 1,
                quantity: 1000,
                unit_price: total,
            }],
        };

        actions::invoices::create(&member, draft).await
    })
    .await
}

/// A final, unpaid invoice of `total` dirhams.
pub async fn final_invoice(tenant: &Tenant, user: &User, total: i64) -> laravel::Result<Invoice> {
    let invoice = proforma(tenant, user, total).await?;
    let member = member(tenant, user).await?;

    in_tenant(tenant, || actions::invoices::finalize(&member, &invoice)).await
}

/// The `TenantUser` behind `user` in `tenant`, as `TenantUser::current` loads it for a request.
pub async fn member(tenant: &Tenant, user: &User) -> laravel::Result<TenantUser> {
    TenantUser::query()
        .with(TenantUser::tenant)
        .with(TenantUser::role)
        .filter(TenantUser::tenant_id.eq(tenant.id) & TenantUser::user_id.eq(user.id))
        .first_or_fail()
        .await
}

/// How many pages a PDF has, counting its page objects (`/Type/Pages` is the page tree, not a page).
pub fn page_count(pdf: &[u8]) -> usize {
    pdf.windows(11)
        .filter(|window| window.starts_with(b"/Type/Page") && window[10] != b's')
        .count()
}

/// The width of a PDF's first page in points: about 226.8 for the 80 mm receipt, 595.3 for A4.
pub fn page_width(pdf: &[u8]) -> f64 {
    let start = pdf
        .windows(10)
        .position(|window| window == b"/MediaBox[")
        .expect("the PDF has a page")
        + 10;
    let media_box = String::from_utf8_lossy(&pdf[start..start + 40]);

    media_box
        .split([' ', ']'])
        .nth(2)
        .and_then(|width| width.parse().ok())
        .expect("the media box has a width")
}

/// Whether the PDF embeds a raster image, such as the company logo.
pub fn has_image(pdf: &[u8]) -> bool {
    pdf.windows(14).any(|window| window == b"/Subtype/Image")
}
