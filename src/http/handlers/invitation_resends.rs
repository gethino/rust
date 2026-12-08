use laravel::prelude::*;

use crate::actions;
use crate::models::{InvitationPolicy, TenantInvitation, TenantUser};

pub async fn store(tenant_invitation: TenantInvitation) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(InvitationPolicy::update, &tenant_invitation).await?;
    laravel::abort_unless(tenant_invitation.accepted_at.is_none(), 404)?;

    actions::tenants::resend(tenant_invitation).await?;

    laravel::inertia::flash("status", "invitation_sent")?;

    Ok(Redirect::back())
}
