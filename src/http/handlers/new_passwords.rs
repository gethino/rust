use laravel::auth::{Auth, Passwords};
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::dashboard;
use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct ResetPassword {
    #[validate(required.message("required"))]
    token: String,
    #[transform(lowercase)]
    #[validate(required.message("required"))]
    username: String,
    #[validate(required.message("required"), password.message("weak_password"), confirmed.message("confirmed"))]
    password: Password,
}

#[laravel::query]
pub struct ResetLink {
    #[default]
    username: String,
}

#[laravel::auth::page(reset_password)]
pub async fn create(
    passwords: Passwords<User>,
    Params(token): Params<String>,
    Query(ResetLink { username }): Query<ResetLink>,
) -> laravel::Result<Page> {
    let email = User::email_for(&username).await?;
    let valid = passwords.validate(&email, &token).await?.is_some();

    Ok(inertia::render("auth/ResetPassword", props! { token, username, valid }))
}

pub async fn store(
    passwords: Passwords<User>,
    auth: Auth<User>,
    Valid(form): Valid<ResetPassword>,
) -> laravel::Result<Redirect> {
    let email = User::email_for(&form.username).await?;
    let user = passwords.reset(&email, &form.token, &form.password).await?;

    auth.login(&user).await?;
    activity::log_for(Some(user.id), None, "password.reset", None, None).await;

    Ok(redirect!(dashboard::show))
}
