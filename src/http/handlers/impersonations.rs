use laravel::auth::{Auth, Authenticated};
use laravel::inertia;
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::{companies, dashboard};
use crate::models::{OWNER, Role, Tenant, TenantUser, User};

/// Sign the super admin in as the company's first owner, remembering who they really are.
pub async fn store(
    admin: Authenticated<User>,
    auth: Auth<User>,
    session: Session,
    tenant: Tenant,
) -> laravel::Result<Redirect> {
    laravel::abort_unless(!tenant.is_disabled(), 404)?;

    let owner_role = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::is_system.eq(true) & Role::name.eq(OWNER))
        .first_or_fail()
        .await?;
    let Some(owner) = TenantUser::query()
        .with(TenantUser::user)
        .filter(TenantUser::role_id.eq(owner_role.id))
        .order_by(TenantUser::id)
        .first()
        .await?
    else {
        inertia::flash("status", "no_owner")?;

        return Ok(Redirect::back());
    };
    laravel::abort_unless(!owner.user.is_super_admin, 404)?;

    auth.login(&owner.user).await?;
    session.put("impersonator_id", admin.id);
    session.put("tenant_id", tenant.id);

    activity::log_for(
        Some(admin.id),
        Some(tenant.id),
        "impersonation.started",
        Some(("member", owner.user.id, &owner.user.email)),
        None,
    )
    .await;
    tracing::info!(
        admin_id = admin.id,
        user_id = owner.user_id,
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
