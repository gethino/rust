use app::models::User;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn admin_password_sets_a_new_password_for_an_existing_user(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.command("admin:password SARA@example.com")
        .await
        .assert_successful()
        .assert_output_contains("One-time password:");

    app.post("/login")
        .form([("username", user.username.as_str()), ("password", "password")])
        .await
        .assert_invalid(&["username"]);

    Ok(())
}

#[laravel::test]
async fn admin_password_fails_for_an_unknown_email(app: Application) -> laravel::Result<()> {
    app.command("admin:password nobody@example.com").await.assert_failed();

    Ok(())
}
