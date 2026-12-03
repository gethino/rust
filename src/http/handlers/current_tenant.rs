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
    let is_member = TenantUser::query()
        .filter(TenantUser::user_id.eq(user.id) & TenantUser::tenant_id.eq(form.tenant_id))
        .exists()
        .await?;
    laravel::abort_unless(is_member, 404)?;

    session.put("tenant_id", form.tenant_id);

    Ok(redirect!(dashboard::show))
}
