use laravel::inertia::{self, Page, props};
use laravel::model::update as save;
use laravel::prelude::*;
use laravel::validation::invalid;
use serde_json::{Value, json};

use crate::activity;
use crate::models::{MemberPolicy, Role, TenantInvitation, TenantUser, User};

#[laravel::input]
#[validate(authenticated)]
pub struct ChangeRole {
    role_id: u64,
}

pub async fn index() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(MemberPolicy::view_any, ()).await?;

    let members: Vec<Value> = TenantUser::query()
        .with((TenantUser::user, TenantUser::role))
        .filter(TenantUser::tenant_id.eq(member.tenant_id))
        .order_by(TenantUser::id)
        .get()
        .await?
        .iter()
        .map(|row| {
            json!({
                "id": row.id,
                "name": row.user.name,
                "email": row.user.email,
                "roleId": row.role_id,
                "roleName": row.role.name,
                "isOwner": row.is_owner(),
                "isYou": row.user_id == member.user_id,
            })
        })
        .collect();

    let mut invitations = Vec::new();
    for invitation in TenantInvitation::query()
        .with(TenantInvitation::role)
        .filter(TenantInvitation::tenant_id.eq(member.tenant_id) & TenantInvitation::accepted_at.is_null())
        .order_by(TenantInvitation::id.desc())
        .get()
        .await?
    {
        invitations.push(json!({
            "id": invitation.id,
            "email": invitation.email,
            "roleName": invitation.role.name,
            "expiresAt": invitation.expires_at,
            "pending": invitation.is_pending(),
            "url": invitation.url()?,
        }));
    }

    let roles = Role::query()
        .filter(Role::tenant_id.eq(member.tenant_id))
        .order_by(Role::id)
        .get()
        .await?;

    Ok(inertia::render(
        "settings/Members",
        props! { members, invitations, roles, canManageOwners => member.is_owner() },
    ))
}

pub async fn update(mut tenant_user: TenantUser, Valid(form): Valid<ChangeRole>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let target = TenantUser::query()
        .with(TenantUser::role)
        .find_or_fail(tenant_user.id)
        .await?;
    member.authorize(MemberPolicy::update, &target).await?;

    let Some(role) = Role::find(form.role_id)
        .await?
        .filter(|role| role.tenant_id == member.tenant_id)
    else {
        invalid!(role_id => "invalid");
    };
    if role.is_owner() && !member.is_owner() {
        invalid!(role_id => "owner_only");
    }
    if target.is_owner() && !role.is_owner() && TenantUser::owners_count(member.tenant_id).await? <= 1 {
        invalid!(role_id => "last_owner");
    }

    save!(tenant_user { role_id: role.id }).await?;
    let user = User::find_or_fail(target.user_id).await?;
    activity::log(
        "member.role_changed",
        Some(("member", user.id, &user.email)),
        Some(&format!("{} → {}", target.role.name, role.name)),
    )
    .await;

    Ok(Redirect::back())
}

pub async fn destroy(tenant_user: TenantUser) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let target = TenantUser::query()
        .with(TenantUser::role)
        .find_or_fail(tenant_user.id)
        .await?;
    member.authorize(MemberPolicy::delete, &target).await?;

    tenant_user.delete().await?;
    let user = User::find_or_fail(target.user_id).await?;
    activity::log("member.removed", Some(("member", user.id, &user.email)), None).await;

    Ok(Redirect::back())
}
