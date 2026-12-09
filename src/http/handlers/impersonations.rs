use laravel::auth::{Auth, Authenticated};
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::{companies, dashboard};
use crate::models::{Tenant, TenantUser, User};

/// Sign the super admin in as one of the company's members, remembering who they really are.
pub async fn store(
    admin: Authenticated<User>,
    auth: Auth<User>,
    session: Session,
    tenant: Tenant,
    tenant_user: TenantUser,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(!tenant.is_disabled() && tenant_user.tenant_id == tenant.id, 404)?;

    let member = User::find_or_fail(tenant_user.user_id).await?;
    laravel::abort_unless(!member.is_super_admin, 404)?;

    auth.login(&member).await?;
    session.put("impersonator_id", admin.id);
    session.put("tenant_id", tenant.id);

    activity::log_for(
        Some(admin.id),
        Some(tenant.id),
        "impersonation.started",
        Some(("member", member.id, &member.email)),
        None,
    )
    .await;
    tracing::info!(
        admin_id = admin.id,
        user_id = member.id,
        tenant_id = tenant.id,
        "impersonation started"
    );

    Ok(redirect!(dashboard::show))
}

/// Sign back in as the super admin who started the impersonation.
pub async fn destroy(auth: Auth<User>, session: Session) -> laravel::Result<Redirect> {
    let Some(admin_id) = session.get::<u64>("impersonator_id") else {
        laravel::abort!(404);
    };
    let admin = User::find_or_fail(admin_id).await?;
    laravel::abort_unless(admin.is_super_admin, 404)?;

    let tenant_id = session.get::<u64>("tenant_id");
    auth.login(&admin).await?;
    session.forget("impersonator_id");
    session.forget("tenant_id");
    activity::log_for(Some(admin.id), tenant_id, "impersonation.stopped", None, None).await;

    Ok(redirect!(companies::index))
}
