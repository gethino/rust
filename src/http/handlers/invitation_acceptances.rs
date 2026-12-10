use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::model::create;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::actions;
use crate::http::handlers::dashboard;
use crate::models::{Tenant, TenantInvitation, User};

#[laravel::input]
#[validate(anyone)]
pub struct NewAccount {
    #[transform(lowercase)]
    #[validate(
        required.message("required"),
        max_length(64).message("too_long::max"),
        alpha_dash.message("alpha_dash"),
        ascii.message("alpha_dash"),
        unique(User::username).message("taken")
    )]
    username: String,
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[validate(required.message("required"), password.message("weak_password"), confirmed.message("confirmed"))]
    password: Password,
}

#[laravel::input]
#[validate(anyone)]
pub struct ExistingAccount {
    #[validate(required.message("required"))]
    password: Password,
}

pub async fn store(
    auth: Auth<User>,
    tenant_invitation: TenantInvitation,
    request: Request,
) -> laravel::Result<Redirect> {
    let invitation = tenant_invitation;
    if !invitation.is_pending() {
        invalid!(password => "invitation_expired");
    }
    if Tenant::find_or_fail(invitation.tenant_id).await?.is_disabled() {
        invalid!(password => "company_disabled");
    }

    let user = match User::query().filter(User::email.eq(&invitation.email)).first().await? {
        Some(user) => {
            let form: ExistingAccount = request.validate().await?;
            let Some(user) = auth.validate(&user.username, &form.password).await? else {
                invalid!(password => "wrong_password");
            };
            user
        }
        None => {
            let form: NewAccount = request.validate().await?;
            create!(User {
                name: &form.name,
                username: &form.username,
                email: &invitation.email,
                email_verified_at: laravel::now(),
                password: &form.password,
            })
            .await?
        }
    };

    let tenant_id = invitation.tenant_id;
    actions::tenants::accept(invitation, &user).await?;

    auth.login(&user).await?;
    request.session()?.put("tenant_id", tenant_id);

    Ok(redirect!(dashboard::show))
}
