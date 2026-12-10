use laravel::hash::Password;
use laravel::inertia;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::actions;
use crate::activity;
use crate::models::{Role, Tenant, TenantUser, User};

#[laravel::input]
#[validate(authenticated)]
pub struct AddMember {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[transform(lowercase)]
    #[validate(
        required.message("required"),
        max_length(64).message("too_long::max"),
        alpha_dash.message("alpha_dash"),
        ascii.message("alpha_dash"),
        unique(User::username).message("taken")
    )]
    username: String,
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"), max_length(255).message("too_long::max"))]
    email: String,
    role_id: u64,
    #[validate(password.message("weak_password"))]
    password: Option<Password>,
}

/// Add a member to a company without an invitation; the generated password is shown once.
pub async fn store(tenant: Tenant, Valid(form): Valid<AddMember>) -> laravel::Result<Redirect> {
    let Some(role) = Role::find(form.role_id)
        .await?
        .filter(|role| role.tenant_id == tenant.id)
    else {
        invalid!(role_id => "invalid");
    };

    if let Some(user) = User::query().filter(User::email.eq(&form.email)).first().await?
        && TenantUser::query()
            .filter(TenantUser::tenant_id.eq(tenant.id) & TenantUser::user_id.eq(user.id))
            .exists()
            .await?
    {
        invalid!(email => "already_member");
    }

    let (user, generated) = actions::tenants::add_member(
        &tenant,
        &role,
        &form.name,
        &form.username,
        &form.email,
        form.password.as_ref(),
    )
    .await?;
    activity::log_in(
        tenant.id,
        "member.added",
        Some(("member", user.id, &user.email)),
        Some(&role.name),
    )
    .await;

    inertia::flash("status", "member_added")?;
    if let Some(password) = generated {
        inertia::flash("account_username", form.username)?;
        inertia::flash("generated_password", password)?;
    }

    Ok(Redirect::back())
}
