use laravel::console::{Console, command};
use laravel::model::{create, update};

use crate::activity;
use crate::models::User;

/// Make a user a super admin, creating the account with a one-time password when the email is new.
#[command("admin:create")]
async fn create_admin(
    /// The email address to sign in with.
    email: String,
    /// The name for a new account.
    #[arg(long, default_value = "Super Admin")]
    name: String,
    console: &mut Console,
) -> laravel::Result<()> {
    let email = email.to_lowercase();

    if let Some(mut user) = User::query().filter(User::email.eq(&email)).first().await? {
        update!(user { is_super_admin: true }).await?;
        activity::log_for(None, None, "admin.promoted", Some(("user", user.id, &email)), None).await;
        console.success(format!("{email} is now a super admin."));

        return Ok(());
    }

    let password = laravel::str::random(16);
    let user = create!(User {
        name,
        email: &email,
        email_verified_at: laravel::now(),
        password: &password,
        is_super_admin: true,
    })
    .await?;
    activity::log_for(None, None, "admin.created", Some(("user", user.id, &email)), None).await;

    console.success(format!("Created the super admin {email}."));
    console.line(format!("One-time password: {password}"));

    Ok(())
}

/// Set a new one-time password for an existing user.
#[command("admin:password")]
async fn reset_password(
    /// The email address of the user.
    email: String,
    console: &mut Console,
) -> laravel::Result<()> {
    let email = email.to_lowercase();

    let Some(mut user) = User::query().filter(User::email.eq(&email)).first().await? else {
        return Err(laravel::Error::msg(format!("No user has the email {email}.")));
    };

    let password = laravel::str::random(16);
    update!(user { password: &password }).await?;
    activity::log_for(
        None,
        None,
        "password.reset_by_admin",
        Some(("user", user.id, &email)),
        None,
    )
    .await;

    console.success(format!("Reset the password for {email}."));
    console.line(format!("One-time password: {password}"));

    Ok(())
}
