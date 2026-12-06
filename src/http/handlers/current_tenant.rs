use laravel::auth::Authenticated;
use laravel::prelude::*;

use crate::http::handlers::dashboard;
use crate::models::{TenantUser, User};

#[laravel::input]
#[validate(authenticated)]
pub struct SwitchTenant {
    tenant_id: u64,
}

pub async fn update(
    user: Authenticated<User>,
    session: Session,
    Valid(form): Valid<SwitchTenant>,
) -> laravel::Result<Redirect> {
    let membership = TenantUser::query()
        .with(TenantUser::tenant)
        .filter(TenantUser::user_id.eq(user.id) & TenantUser::tenant_id.eq(form.tenant_id))
        .first()
        .await?;
    laravel::abort_unless(
        membership.is_some_and(|membership| !membership.tenant.is_disabled()),
        404,
    )?;

    session.put("tenant_id", form.tenant_id);

    Ok(redirect!(dashboard::show))
}
