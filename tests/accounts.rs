use app::mail::ResetPassword;
use app::models::User;
use laravel::mail;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn users_can_reset_a_forgotten_password(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.post("/forgot-password")
        .form([("username", "Sara")])
        .await
        .assert_redirect_to("/login");

    let token = mail.queued::<ResetPassword>()[0].mailable().token.clone();

    app.get(format!("/reset-password/{token}?username={}", user.username))
        .await
        .assert_ok()
        .assert_inertia()
        .component("auth/ResetPassword")
        .equals("valid", true);

    app.post("/reset-password")
        .form([
            ("token", token.as_str()),
            ("username", user.username.as_str()),
            ("password", "a-brand-new-password"),
            ("password_confirmation", "a-brand-new-password"),
        ])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    app.post("/login")
        .form([("username", user.username.as_str()), ("password", "password")])
        .await
        .assert_invalid(&["username"]);

    Ok(())
}

#[laravel::test]
async fn unknown_emails_get_the_same_answer_and_no_mail(app: Application) {
    let mail = mail::fake();

    app.post("/forgot-password")
        .form([("username", "nobody")])
        .await
        .assert_redirect_to("/login");

    mail.assert_nothing_sent();
}

#[laravel::test]
async fn bad_reset_tokens_are_rejected(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.get(format!("/reset-password/nope?username={}", user.username))
        .await
        .assert_ok()
        .assert_inertia()
        .equals("valid", false);

    app.post("/reset-password")
        .form([
            ("token", "nope"),
            ("username", user.username.as_str()),
            ("password", "a-brand-new-password"),
            ("password_confirmation", "a-brand-new-password"),
        ])
        .await
        .assert_invalid(&["email"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn users_can_update_their_profile(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.get("/account/profile")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("account/Profile")
        .equals("profile.username", "sara")
        .equals("profile.email", "sara@example.com");

    app.put("/account/profile")
        .acting_as(&user)
        .form([
            ("name", "Sara Ali"),
            ("username", "Sara_Ali"),
            ("email", "Sara.Ali@Example.com"),
            ("current_password", "password"),
        ])
        .await
        .assert_redirect_to("/account/profile");

    let user = User::find_or_fail(user.id).await?;
    assert_eq!(
        (user.name.as_str(), user.username.as_str(), user.email.as_str()),
        ("Sara Ali", "sara_ali", "sara.ali@example.com")
    );

    Ok(())
}

#[laravel::test]
async fn profile_changes_need_the_current_password_and_a_free_email(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;
    create!(User::factory() { email: "taken@example.com" }).await?;

    app.put("/account/profile")
        .acting_as(&user)
        .form([
            ("name", "Sara"),
            ("username", "sara"),
            ("email", "sara@example.com"),
            ("current_password", "nope"),
        ])
        .await
        .assert_invalid_messages(&[("current_password", "wrong_password")]);
    app.put("/account/profile")
        .acting_as(&user)
        .form([
            ("name", "Sara"),
            ("username", "sara"),
            ("email", "taken@example.com"),
            ("current_password", "password"),
        ])
        .await
        .assert_invalid_messages(&[("email", "taken")]);

    Ok(())
}

#[laravel::test]
async fn a_reset_link_can_be_requested_by_email(app: Application) -> laravel::Result<()> {
    let mail = mail::fake();
    create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.post("/forgot-password")
        .form([("username", "Sara@Example.com")])
        .await
        .assert_redirect_to("/login");

    mail.assert_queued_to::<ResetPassword>("sara@example.com");

    Ok(())
}
