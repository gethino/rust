use laravel::inertia;
use laravel::prelude::*;

use crate::actions;
use crate::activity;
use crate::http::handlers::companies::InviteOwner;
use crate::models::{OWNER, Role, Tenant};

/// Invite another owner when the first owner's link was lost or never accepted.
pub async fn store(tenant: Tenant, Valid(form): Valid<InviteOwner>) -> laravel::Result<Redirect> {
    let owner = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(OWNER))
        .first_or_fail()
        .await?;
    let invitation = actions::tenants::invite(&tenant, &owner, &form.email, None).await?;

    activity::log_in(
        tenant.id,
        "invitation.sent",
        Some(("invitation", invitation.id, &invitation.email)),
        Some(OWNER),
    )
    .await;
    inertia::flash("status", "invitation_sent")?;
    inertia::flash("invitation_url", invitation.url()?)?;

    Ok(Redirect::back())
}
