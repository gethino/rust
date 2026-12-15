use laravel::auth::Authenticated;
use laravel::container::Inject;
use laravel::db;
use laravel::http::{Next, middleware};
use laravel::prelude::*;

use crate::models::{Tenant, TenantUser, User};
use crate::services::tenant_databases::TenantDatabases;

/// Run the request against the signed-in user's current tenant database.
#[middleware]
pub async fn resolve_tenant(
    user: Authenticated<User>,
    databases: Inject<TenantDatabases>,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    let session = request.session()?;

    let memberships = TenantUser::query()
        .with(TenantUser::tenant)
        .filter(TenantUser::user_id.eq(user.id))
        .order_by(TenantUser::id)
        .get()
        .await?;
    let preferred = session.get::<u64>("tenant_id");
    let active: Vec<_> = memberships
        .iter()
        .filter(|membership| !membership.tenant.is_disabled())
        .collect();

    let Some(membership) = active
        .iter()
        .find(|membership| Some(membership.tenant_id) == preferred)
        .or(active.first())
    else {
        if user.is_super_admin {
            return Ok(Redirect::to("/admin/companies").into_response());
        }
        if memberships.is_empty() {
            laravel::abort!(403, "no_tenant");
        }
        laravel::abort!(403, "company_disabled");
    };
    session.put("tenant_id", membership.tenant_id);

    let tenant = &*membership.tenant;
    let connection = databases.connect(tenant).await?;

    laravel::context::add("tenant_id", tenant.id);
    laravel::context::add("user_id", user.id);
    if let Some(admin_id) = session.get::<u64>("impersonator_id") {
        laravel::context::add("impersonator_id", admin_id);
    }

    Ok(db::using_connection(&connection, next.run(request)).await)
}

/// Run a signed public link against the database of the company named in its `{tenant}` parameter.
#[middleware]
pub async fn resolve_linked_tenant(
    databases: Inject<TenantDatabases>,
    request: Request,
    next: Next,
) -> laravel::Result<Response> {
    let tenant = Tenant::find_or_fail(request.route_as::<u64>("tenant")?).await?;
    laravel::abort_if(tenant.is_disabled(), 404)?;
    let connection = databases.connect(&tenant).await?;
    laravel::context::add("tenant_id", tenant.id);

    Ok(db::using_connection(&connection, next.run(request)).await)
}
