use laravel::console::{Console, command};
use laravel::model::{create, update};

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
        console.success(format!("{email} is now a super admin."));

        return Ok(());
    }

    let password = laravel::str::random(16);
    create!(User {
        name,
        email: &email,
        email_verified_at: laravel::now(),
        password: &password,
        is_super_admin: true,
    })
    .await?;

    console.success(format!("Created the super admin {email}."));
    console.line(format!("One-time password: {password}"));

    Ok(())
}
