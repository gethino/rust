use laravel::prelude::*;

use crate::actions;
use crate::activity;
use crate::models::{InvitationPolicy, TenantInvitation, TenantUser};

pub async fn store(tenant_invitation: TenantInvitation) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(InvitationPolicy::update, &tenant_invitation).await?;
    laravel::abort_unless(tenant_invitation.accepted_at.is_none(), 404)?;

    let (id, email) = (tenant_invitation.id, tenant_invitation.email.clone());
    actions::tenants::resend(tenant_invitation).await?;
    activity::log("invitation.resent", Some(("invitation", id, &email)), None).await;

    laravel::inertia::flash("status", "invitation_sent")?;

    Ok(Redirect::back())
}
