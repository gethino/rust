use app::models::{OWNER, User};
use app::testing::member_of_new_tenant;
use laravel::model::create;
use laravel::testing::prelude::*;

#[laravel::test]
async fn the_login_page_renders(app: Application) {
    app.get("/login")
        .await
        .assert_ok()
        .assert_inertia()
        .component("auth/Login");
}

#[laravel::test]
async fn members_can_log_in(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.post("/login")
        .form([("username", user.username.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn members_can_log_in_with_their_email(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.post("/login")
        .form([("username", "sara@example.com"), ("password", "password")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn a_wrong_password_is_rejected(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { username: "sara", email: "sara@example.com" }).await?;

    app.post("/login")
        .form([("username", user.username.as_str()), ("password", "nope")])
        .await
        .assert_invalid(&["username"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn members_can_log_out(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.post("/logout")
        .acting_as(&user)
        .await
        .assert_redirect_to("/login")
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn guests_can_choose_a_language(app: Application) {
    let response = app.put("/locale").form([("locale", "en")]).await;

    app.get("/login")
        .with_cookies_from(&response)
        .await
        .assert_inertia()
        .equals("locale", "en");
}

#[laravel::test]
async fn members_can_view_the_change_password_page(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.get("/account/password")
        .acting_as(&user)
        .await
        .assert_ok()
        .assert_inertia()
        .component("account/Password");

    app.get("/account/password").await.assert_redirect_to("/login");

    Ok(())
}

#[laravel::test]
async fn members_can_change_their_password(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.put("/account/password")
        .acting_as(&user)
        .form([
            ("current_password", "password"),
            ("password", "a-new-password"),
            ("password_confirmation", "a-new-password"),
        ])
        .await
        .assert_redirect_to("/account/password");

    app.post("/login")
        .form([("username", user.username.as_str()), ("password", "a-new-password")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);
    app.post("/login")
        .form([("username", user.username.as_str()), ("password", "password")])
        .await
        .assert_invalid(&["username"])
        .assert_guest();

    Ok(())
}

#[laravel::test]
async fn a_wrong_current_password_is_rejected(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.put("/account/password")
        .acting_as(&user)
        .form([
            ("current_password", "nope"),
            ("password", "a-new-password"),
            ("password_confirmation", "a-new-password"),
        ])
        .await
        .assert_invalid_messages(&[("current_password", "wrong_password")]);

    Ok(())
}

#[laravel::test]
async fn weak_or_unconfirmed_passwords_are_rejected(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.put("/account/password")
        .acting_as(&user)
        .form([
            ("current_password", "password"),
            ("password", "short"),
            ("password_confirmation", "short"),
        ])
        .await
        .assert_invalid_messages(&[("password", "weak_password")]);
    app.put("/account/password")
        .acting_as(&user)
        .form([
            ("current_password", "password"),
            ("password", "a-new-password"),
            ("password_confirmation", "different-password"),
        ])
        .await
        .assert_invalid_messages(&[("password", "confirmed")]);

    Ok(())
}
