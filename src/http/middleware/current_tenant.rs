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

    let Some(membership) = membership(user.id, session.get::<u64>("tenant_id")).await? else {
        laravel::abort!(403, "no_tenant");
    };
    session.put("tenant_id", membership.tenant_id);

    let tenant = Tenant::find_or_fail(membership.tenant_id).await?;
    let connection = databases.connect(&tenant).await?;

    laravel::context::add("tenant_id", tenant.id);
    laravel::context::add("user_id", user.id);

    Ok(db::using_connection(&connection, next.run(request)).await)
}

async fn membership(user_id: u64, preferred: Option<u64>) -> laravel::Result<Option<TenantUser>> {
    let memberships = TenantUser::query().filter(TenantUser::user_id.eq(user_id));

    if let Some(tenant_id) = preferred
        && let Some(membership) = memberships
            .clone()
            .filter(TenantUser::tenant_id.eq(tenant_id))
            .first()
            .await?
    {
        return Ok(Some(membership));
    }

    memberships.order_by(TenantUser::id).first().await
}
