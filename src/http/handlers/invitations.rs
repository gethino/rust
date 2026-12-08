use laravel::inertia::{self, Page, props};
use laravel::prelude::*;
use laravel::url;
use laravel::validation::invalid;
use serde_json::json;

use crate::actions;
use crate::activity;
use crate::http::handlers::invitation_acceptances;
use crate::models::{InvitationPolicy, Role, Tenant, TenantInvitation, TenantUser, User};

#[laravel::input]
#[validate(authenticated)]
pub struct InviteMember {
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"), max_length(255).message("too_long::max"))]
    email: String,
    role_id: u64,
}

pub async fn show(tenant_invitation: TenantInvitation) -> laravel::Result<Page> {
    let invitation = tenant_invitation;
    let tenant = Tenant::find_or_fail(invitation.tenant_id).await?;
    let role = Role::find_or_fail(invitation.role_id).await?;
    let has_account = User::query().filter(User::email.eq(&invitation.email)).exists().await?;
    let accept_url = url::temporary_signed_route(invitation_acceptances::store, invitation.expires_at, &invitation)?;

    Ok(inertia::render(
        "auth/AcceptInvitation",
        props! {
            invitation => json!({
                "email": invitation.email,
                "tenant": tenant.name,
                "role": role.name,
                "pending": invitation.is_pending(),
            }),
            hasAccount => has_account,
            acceptUrl => accept_url,
            locale => tenant.locale,
        },
    ))
}

pub async fn store(Valid(form): Valid<InviteMember>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let Some(role) = Role::find(form.role_id).await? else {
        invalid!(role_id => "invalid");
    };
    member.authorize(InvitationPolicy::create, &role).await?;

    if let Some(user) = User::query().filter(User::email.eq(&form.email)).first().await?
        && TenantUser::query()
            .filter(TenantUser::tenant_id.eq(member.tenant_id) & TenantUser::user_id.eq(user.id))
            .exists()
            .await?
    {
        invalid!(email => "already_member");
    }

    let invitation = actions::tenants::invite(&member.tenant, &role, &form.email, Some(member.user_id)).await?;
    activity::log(
        "invitation.sent",
        Some(("invitation", invitation.id, &invitation.email)),
        Some(&role.name),
    )
    .await;

    inertia::flash("status", "invitation_sent")?;

    Ok(Redirect::back())
}

pub async fn destroy(tenant_invitation: TenantInvitation) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(InvitationPolicy::delete, &tenant_invitation).await?;

    let (id, email) = (tenant_invitation.id, tenant_invitation.email.clone());
    tenant_invitation.delete().await?;
    activity::log("invitation.revoked", Some(("invitation", id, &email)), None).await;

    Ok(Redirect::back())
}
