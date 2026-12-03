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
        .form([("email", user.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/")
        .assert_authenticated_as(&user);

    Ok(())
}

#[laravel::test]
async fn a_wrong_password_is_rejected(app: Application) -> laravel::Result<()> {
    let user = create!(User::factory() { email: "sara@example.com" }).await?;

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "nope")])
        .await
        .assert_invalid(&["email"])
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
