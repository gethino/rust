use laravel::auth::Auth;
use laravel::hash::Password;
use laravel::inertia::{self, Inertia, Page, props};
use laravel::prelude::*;
use laravel::rate_limit::{self, Limit};
use laravel::validation::ValidRequest;

use crate::activity;
use crate::http::handlers::dashboard;
use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct Login {
    #[transform(lowercase)]
    #[validate(required.message("required"))]
    username: String,
    #[validate(required.message("required"))]
    password: Password,
    #[serde(default)]
    remember: bool,
}

#[laravel::auth::page(login)]
pub async fn create() -> Page {
    inertia::render("auth/Login", props! {})
}

pub async fn store(auth: Auth<User>, login: ValidRequest<Login>) -> laravel::Result<Redirect> {
    let limit = Limit::per_minute(5);
    let key = format!("login:{}|{}", login.username, login.request().ip());

    rate_limit::check(&key, limit).await??;

    let username = User::username_for(&login.username).await?;

    if let Err(error) = auth.attempt(&username, &login.password).remember(login.remember).await {
        rate_limit::hit(&key, limit).await?;
        activity::log_for(None, None, "login.failed", None, Some(&login.username)).await;
        return Err(error);
    }

    rate_limit::clear(&key).await?;
    if let Some(user) = auth.user().await? {
        activity::log_for(Some(user.id), None, "login", None, None).await;
    }

    Ok(Redirect::intended(dashboard::show, ()))
}

pub async fn destroy(auth: Auth<User>, inertia: Inertia) -> laravel::Result<Redirect> {
    auth.logout().await?;

    inertia.clear_history();

    Ok(redirect!(create))
}
