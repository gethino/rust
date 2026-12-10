use laravel::db::Json;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use serde_json::json;

use crate::actions;
use crate::activity;
use crate::models::{Locale, Module, OWNER, Role, Tenant, TenantInvitation, TenantUser, User};
use crate::services::tenant_databases::TenantDatabases;

#[laravel::input]
#[validate(authenticated)]
pub struct NewCompany {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[transform(lowercase)]
    #[validate(
        required.message("required"),
        max_length(64).message("too_long::max"),
        alpha_dash.message("alpha_dash"),
        ascii.message("alpha_dash"),
        unique(Tenant::slug).message("taken")
    )]
    slug: String,
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"), max_length(255).message("too_long::max"))]
    owner_email: String,
    #[validate(required.message("required"), invalid = "invalid")]
    locale: Locale,
    /// `account` creates the owner's account now; anything else emails an invitation.
    owner_mode: Option<String>,
    #[validate(required_if(owner_mode, "account").message("required"), max_length(255).message("too_long::max"))]
    owner_name: Option<String>,
    #[transform(lowercase)]
    #[validate(
        required_if(owner_mode, "account").message("required"),
        max_length(64).message("too_long::max"),
        alpha_dash.message("alpha_dash"),
        ascii.message("alpha_dash"),
        unique(User::username).message("taken")
    )]
    owner_username: Option<String>,
    #[validate(password.message("weak_password"))]
    owner_password: Option<Password>,
}

pub async fn index() -> laravel::Result<Page> {
    let companies: Vec<_> = Tenant::query()
        .order_by(Tenant::id)
        .get()
        .await?
        .into_iter()
        .map(|tenant| {
            json!({
                "id": tenant.id,
                "name": tenant.name,
                "slug": tenant.slug,
                "locale": tenant.locale,
                "disabledAt": tenant.disabled_at,
                "createdAt": tenant.created_at,
            })
        })
        .collect();

    Ok(inertia::render("admin/Companies", props! { companies }))
}

#[laravel::input]
#[validate(authenticated)]
pub struct EditCompany {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[validate(required.message("required"), invalid = "invalid")]
    locale: Locale,
    #[serde(default)]
    modules: Vec<Module>,
}

#[laravel::input]
#[validate(authenticated)]
pub struct InviteOwner {
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"), max_length(255).message("too_long::max"))]
    pub email: String,
}

pub async fn show(tenant: Tenant) -> laravel::Result<Page> {
    let members: Vec<_> = TenantUser::query()
        .with((TenantUser::user, TenantUser::role))
        .filter(TenantUser::tenant_id.eq(tenant.id))
        .order_by(TenantUser::id)
        .get()
        .await?
        .iter()
        .map(|row| {
            json!({
                "id": row.id,
                "name": row.user.name,
                "email": row.user.email,
                "roleName": row.role.name,
            })
        })
        .collect();

    let mut invitations = Vec::new();
    for invitation in TenantInvitation::query()
        .with(TenantInvitation::role)
        .filter(TenantInvitation::tenant_id.eq(tenant.id) & TenantInvitation::accepted_at.is_null())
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

    let roles: Vec<_> = Role::query()
        .filter(Role::tenant_id.eq(tenant.id))
        .order_by(Role::id)
        .get()
        .await?
        .into_iter()
        .map(|role| json!({ "id": role.id, "name": role.name }))
        .collect();

    Ok(inertia::render(
        "admin/Company",
        props! {
            company => json!({
                "id": tenant.id,
                "name": tenant.name,
                "slug": tenant.slug,
                "locale": tenant.locale,
                "disabledAt": tenant.disabled_at,
                "createdAt": tenant.created_at,
                "modules": tenant.modules_available,
            }),
            modules => Module::ALL,
            members,
            invitations,
            roles,
        },
    ))
}

pub async fn update(mut tenant: Tenant, Valid(form): Valid<EditCompany>) -> laravel::Result<Redirect> {
    update!(tenant {
        name: form.name,
        locale: form.locale,
        modules_available: Json(
            Module::ALL
                .into_iter()
                .filter(|module| form.modules.contains(module))
                .collect()
        ),
    })
    .await?;
    activity::log_in(
        tenant.id,
        "company.updated",
        Some(("company", tenant.id, &tenant.name)),
        None,
    )
    .await;

    inertia::flash("status", "saved")?;

    Ok(Redirect::back())
}

pub async fn store(databases: Inject<TenantDatabases>, Valid(form): Valid<NewCompany>) -> laravel::Result<Redirect> {
    let tenant = actions::tenants::create(&databases, &form.name, &form.slug, form.locale).await?;
    let owner = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(OWNER))
        .first_or_fail()
        .await?;
    activity::log_in(
        tenant.id,
        "company.created",
        Some(("company", tenant.id, &tenant.name)),
        None,
    )
    .await;
    inertia::flash("status", "company_created")?;

    if form.owner_mode.as_deref() == Some("account") {
        let name = form.owner_name.as_deref().unwrap_or_default();
        let username = form.owner_username.as_deref().unwrap_or_default();
        let (_, generated) = actions::tenants::add_member(
            &tenant,
            &owner,
            name,
            username,
            &form.owner_email,
            form.owner_password.as_ref(),
        )
        .await?;

        if let Some(password) = generated {
            inertia::flash("account_username", username)?;
            inertia::flash("generated_password", password)?;
        }
    } else {
        let invitation = actions::tenants::invite(&tenant, &owner, &form.owner_email, None).await?;
        inertia::flash("invitation_url", invitation.url()?)?;
    }

    Ok(Redirect::back())
}
