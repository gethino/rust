use laravel::auth::Passwords;
use laravel::inertia::{self, Page, props};
use laravel::mail;
use laravel::prelude::*;

use crate::activity;
use crate::http::handlers::{new_passwords, sessions};
use crate::mail::ResetPassword;
use crate::models::User;

#[laravel::input]
#[validate(anyone)]
pub struct ForgotPassword {
    #[transform(lowercase)]
    #[validate(required.message("required"), email.message("email"))]
    email: String,
}

pub async fn create() -> Page {
    inertia::render("auth/ForgotPassword", props! {})
}

pub async fn store(passwords: Passwords<User>, Valid(form): Valid<ForgotPassword>) -> laravel::Result<Redirect> {
    passwords
        .send_reset_link_with(&form.email, async |user, token| {
            let url = route!(new_passwords::create, token = &token, email = &form.email)?;

            mail::to(&user).queue(ResetPassword { token, url }).await
        })
        .await?;

    activity::log_for(None, None, "password.reset_requested", None, Some(&form.email)).await;
    inertia::flash("status", "reset_link_sent")?;

    Ok(redirect!(sessions::create))
}
