use app::models::{OWNER, User, WaitlistEntry};
use app::testing::member_of_new_tenant;
use laravel::testing::prelude::*;

#[laravel::test]
async fn guests_see_the_landing_page_and_members_go_to_their_dashboard(app: Application) -> laravel::Result<()> {
    app.get("/").await.assert_ok().assert_inertia().component("Landing");

    let (_, owner) = member_of_new_tenant(OWNER).await?;
    app.get("/").acting_as(&owner).await.assert_redirect_to("/dashboard");

    Ok(())
}

#[laravel::test]
async fn anyone_can_join_the_waitlist_and_joining_twice_keeps_one_entry(app: Application) -> laravel::Result<()> {
    for phone in ["0912345678", "+218 91 234 5678"] {
        app.post("/waitlist")
            .form([("name", "Sara"), ("phone", phone), ("business", "Sara Tiles")])
            .await
            .assert_redirect();
    }

    let [entry] = WaitlistEntry::query().get().await?.try_into().unwrap();
    assert_eq!(entry.name, "Sara");
    assert_eq!(entry.phone, "+218912345678");
    assert_eq!(entry.business.as_deref(), Some("Sara Tiles"));

    Ok(())
}

#[laravel::test]
async fn the_waitlist_needs_a_name_and_a_phone_number(app: Application) -> laravel::Result<()> {
    app.post("/waitlist")
        .form([("name", ""), ("phone", "")])
        .await
        .assert_invalid(&["name", "phone"]);

    Ok(())
}

#[laravel::test]
async fn only_super_admins_read_the_waitlist(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/admin/waitlist")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("admin/Waitlist");
    app.get("/admin/waitlist").acting_as(&owner).await.assert_not_found();

    Ok(())
}
