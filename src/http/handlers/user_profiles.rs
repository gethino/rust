use laravel::auth::Authenticated;
use laravel::hash::Password;
use laravel::inertia::{self, Page, props};
use laravel::model::update as save;
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::user_profiles;
use crate::models::User;

#[laravel::input]
#[validate(authenticated)]
pub struct Profile {
    #[validate(required.message("required"), max_length(255).message("too_long::max"))]
    name: String,
    #[transform(lowercase)]
    #[validate(
        required.message("required"),
        email.message("email"),
        max_length(255).message("too_long::max"),
        unique(User::email, ignore = user).message("taken")
    )]
    email: String,
    #[validate(required.message("required"), current_password.message("wrong_password"))]
    current_password: Password,
}

pub async fn edit(user: Authenticated<User>) -> Page {
    inertia::render(
        "account/Profile",
        props! { profile => serde_json::json!({ "name": user.name, "email": user.email }) },
    )
}

pub async fn update(user: Authenticated<User>, Valid(form): Valid<Profile>) -> laravel::Result<Redirect> {
    let mut user = (*user).clone();
    let changed_email = user.email != form.email;
    save!(user {
        name: form.name,
        email: &form.email,
    })
    .await?;
    activity::log_for(
        Some(user.id),
        None,
        "profile.updated",
        None,
        changed_email.then_some(form.email.as_str()),
    )
    .await;

    inertia::flash("status", "saved")?;

    Ok(redirect!(user_profiles::edit))
}
