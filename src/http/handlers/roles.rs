use laravel::db::Json;
use laravel::inertia::{self, Page, props};
use laravel::model::{create, update as save};
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::activity;
use crate::models::{Permission, Role, RolePolicy, TenantUser};

#[laravel::input]
#[validate(authenticated)]
pub struct RoleForm {
    #[validate(required.message("required"), max_length(50).message("too_long::max"))]
    name: String,
    #[serde(default)]
    permissions: Vec<Permission>,
}

pub async fn index() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(RolePolicy::view_any, ()).await?;

    let roles = Role::query()
        .filter(Role::tenant_id.eq(member.tenant_id))
        .order_by(Role::id)
        .get()
        .await?;

    Ok(inertia::render("settings/roles/Index", props! { roles }))
}

pub async fn create() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(RolePolicy::create, ()).await?;

    Ok(inertia::render(
        "settings/roles/Form",
        props! { role => None::<Role>, permissions => available(&member) },
    ))
}

pub async fn store(Valid(form): Valid<RoleForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(RolePolicy::create, ()).await?;

    if is_taken(member.tenant_id, &form.name, None).await? {
        invalid!(name => "taken");
    }

    let role = create!(Role {
        tenant_id: member.tenant_id,
        name: &form.name,
        permissions: Json(dedupe(form.permissions)),
    })
    .await?;
    activity::log("role.created", Some(("role", role.id, &role.name)), None).await;

    Ok(redirect!(index))
}

pub async fn edit(role: Role) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(RolePolicy::update, &role).await?;

    Ok(inertia::render(
        "settings/roles/Form",
        props! { role => Some(role), permissions => available(&member) },
    ))
}

pub async fn update(mut role: Role, Valid(form): Valid<RoleForm>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(RolePolicy::update, &role).await?;

    let name = if role.is_system { role.name.clone() } else { form.name };
    if is_taken(member.tenant_id, &name, Some(role.id)).await? {
        invalid!(name => "taken");
    }

    save!(role {
        name,
        permissions: Json(dedupe(form.permissions))
    })
    .await?;
    activity::log("role.updated", Some(("role", role.id, &role.name)), None).await;

    Ok(redirect!(index))
}

pub async fn destroy(role: Role) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(RolePolicy::delete, &role).await?;

    let (id, name) = (role.id, role.name.clone());
    role.delete().await?;
    activity::log("role.deleted", Some(("role", id, &name)), None).await;

    Ok(redirect!(index))
}

fn available(member: &TenantUser) -> Vec<Permission> {
    Permission::ALL
        .into_iter()
        .filter(|permission| permission.is_active_for(&member.tenant))
        .collect()
}

async fn is_taken(tenant_id: u64, name: &str, except: Option<u64>) -> laravel::Result<bool> {
    let mut query = Role::query().filter(Role::tenant_id.eq(tenant_id) & Role::name.eq(name));
    if let Some(id) = except {
        query = query.filter(Role::id.ne(id));
    }

    query.exists().await
}

fn dedupe(permissions: Vec<Permission>) -> Vec<Permission> {
    Permission::ALL
        .into_iter()
        .filter(|permission| permissions.contains(permission))
        .collect()
}
