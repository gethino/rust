use app::mail::Invitation;
use app::models::{OWNER, Role, Tenant, TenantUser, User};
use app::testing::{join, member, member_of_new_tenant};
use laravel::mail;
use laravel::model::update;
use laravel::testing::prelude::*;

fn company<'a>(slug: &'a str, owner_email: &'a str) -> [(&'a str, &'a str); 4] {
    [
        ("name", "Acme"),
        ("slug", slug),
        ("owner_email", owner_email),
        ("locale", "en"),
    ]
}

#[laravel::test]
async fn super_admins_can_create_a_company(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let mail = mail::fake();

    app.post("/admin/companies")
        .acting_as(&admin)
        .form(company("acme", "Owner@Example.com"))
        .await
        .assert_redirect();

    let tenant = Tenant::query().filter(Tenant::slug.eq("acme")).first_or_fail().await?;
    app.assert_database_has(
        "tenant_invitations",
        json!({ "tenant_id": tenant.id, "email": "owner@example.com" }),
    )
    .await;
    mail.assert_queued_where::<Invitation>(|queued| queued.has_to("owner@example.com"));

    Ok(())
}

#[laravel::test]
async fn super_admins_see_every_company(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    member_of_new_tenant(OWNER).await?;

    app.get("/admin/companies")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("admin/Companies");

    Ok(())
}

#[laravel::test]
async fn other_users_cannot_reach_company_administration(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/admin/companies").acting_as(&owner).await.assert_not_found();
    app.post("/admin/companies")
        .acting_as(&owner)
        .form(company("acme", "owner@example.com"))
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn a_company_slug_must_be_unique_and_url_safe(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let _mail = mail::fake();

    app.post("/admin/companies")
        .acting_as(&admin)
        .form(company("acme", "owner@example.com"))
        .await
        .assert_redirect();

    app.post("/admin/companies")
        .acting_as(&admin)
        .form(company("acme", "other@example.com"))
        .await
        .assert_invalid_messages(&[("slug", "taken")]);

    app.post("/admin/companies")
        .acting_as(&admin)
        .form(company("not a slug", "other@example.com"))
        .await
        .assert_invalid(&["slug"]);

    Ok(())
}

#[laravel::test]
async fn a_super_admin_without_a_company_lands_on_company_administration(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;

    app.get("/dashboard")
        .acting_as(&admin)
        .await
        .assert_redirect_to("/admin/companies");

    Ok(())
}

#[laravel::test]
async fn admin_create_makes_a_super_admin_and_promotes_existing_users(app: Application) -> laravel::Result<()> {
    app.command("admin:create root@example.com")
        .await
        .assert_successful()
        .assert_output_contains("One-time password");

    let root = User::query()
        .filter(User::email.eq("root@example.com"))
        .first_or_fail()
        .await?;
    assert!(root.is_super_admin);

    let member = User::factory().create().await?;
    let command = format!("admin:create {}", member.email);
    app.command(&command).await.assert_successful();

    assert!(User::find_or_fail(member.id).await?.is_super_admin);

    Ok(())
}

#[laravel::test]
async fn super_admins_can_disable_and_enable_a_company(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/dashboard").acting_as(&owner).await.assert_ok();

    app.post(format!("/admin/companies/{}/disabled", tenant.id))
        .acting_as(&admin)
        .await
        .assert_redirect();
    assert!(Tenant::find_or_fail(tenant.id).await?.is_disabled());
    app.get("/dashboard").acting_as(&owner).await.assert_forbidden();

    app.delete(format!("/admin/companies/{}/disabled", tenant.id))
        .acting_as(&admin)
        .await
        .assert_redirect();
    assert!(!Tenant::find_or_fail(tenant.id).await?.is_disabled());
    app.get("/dashboard").acting_as(&owner).await.assert_ok();

    Ok(())
}

#[laravel::test]
async fn other_users_cannot_disable_a_company(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post(format!("/admin/companies/{}/disabled", tenant.id))
        .acting_as(&owner)
        .await
        .assert_not_found();
    assert!(!Tenant::find_or_fail(tenant.id).await?.is_disabled());

    Ok(())
}

#[laravel::test]
async fn a_member_of_a_disabled_and_an_active_company_lands_in_the_active_one(app: Application) -> laravel::Result<()> {
    let (disabled, user) = member_of_new_tenant(OWNER).await?;
    let (active, _) = member_of_new_tenant(OWNER).await?;
    app::testing::join(&active, &user, OWNER).await?;
    let mut disabled = disabled;
    update!(disabled {
        disabled_at: Some(laravel::now())
    })
    .await?;

    app.get("/dashboard")
        .acting_as(&user)
        .with_session(json!({ "tenant_id": disabled.id }))
        .await
        .assert_ok()
        .assert_session_where("tenant_id", |id: u64| id == active.id);

    Ok(())
}

fn impersonation_url(tenant: &Tenant, membership: &TenantUser) -> String {
    format!("/admin/companies/{}/members/{}/impersonation", tenant.id, membership.id)
}

#[laravel::test]
async fn super_admins_can_impersonate_a_company_member(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let staff = User::factory().create().await?;
    let staff_membership = join(&tenant, &staff, "Staff").await?;

    app.post(impersonation_url(&tenant, &staff_membership))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&staff)
        .assert_session_where("impersonator_id", |id: u64| id == admin.id);

    let owner_membership = member(&tenant, &owner).await?;
    app.post(impersonation_url(&tenant, &owner_membership))
        .acting_as(&admin)
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&owner)
        .assert_session_where("impersonator_id", |id: u64| id == admin.id);

    Ok(())
}

#[laravel::test]
async fn impersonation_stops_back_into_the_super_admin(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.delete("/impersonation")
        .acting_as(&owner)
        .with_session(json!({ "impersonator_id": admin.id }))
        .await
        .assert_redirect_to("/admin/companies")
        .assert_authenticated_as(&admin)
        .assert_session_missing("impersonator_id");

    Ok(())
}

#[laravel::test]
async fn stopping_without_impersonating_is_not_found(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.delete("/impersonation").acting_as(&owner).await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn other_users_cannot_impersonate_and_disabled_companies_cannot_be_entered(
    app: Application,
) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let membership = member(&tenant, &owner).await?;
    let url = impersonation_url(&tenant, &membership);

    app.post(&url).acting_as(&owner).await.assert_not_found();

    let mut tenant = tenant;
    update!(tenant {
        disabled_at: Some(laravel::now())
    })
    .await?;
    app.post(&url).acting_as(&admin).await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn super_admins_can_view_and_edit_a_company(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get(format!("/admin/companies/{}", tenant.id))
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("admin/Company")
        .equals("members.0.email", owner.email.as_str());

    app.put(format!("/admin/companies/{}", tenant.id))
        .acting_as(&admin)
        .form([("name", "Renamed"), ("locale", "en")])
        .await
        .assert_redirect();
    assert_eq!(Tenant::find_or_fail(tenant.id).await?.name, "Renamed");

    app.put(format!("/admin/companies/{}", tenant.id))
        .acting_as(&admin)
        .form([("name", ""), ("locale", "en")])
        .await
        .assert_invalid(&["name"]);

    Ok(())
}

#[laravel::test]
async fn super_admins_can_invite_another_owner(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let mail = mail::fake();

    app.post(format!("/admin/companies/{}/invitations", tenant.id))
        .acting_as(&admin)
        .form([("email", "Second@Example.com")])
        .await
        .assert_redirect();

    mail.assert_queued_where::<Invitation>(|queued| {
        queued.has_to("second@example.com") && queued.mailable().role_en == "Owner"
    });

    Ok(())
}

#[laravel::test]
async fn other_users_cannot_manage_a_company(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.get(format!("/admin/companies/{}", tenant.id))
        .acting_as(&owner)
        .await
        .assert_not_found();
    app.put(format!("/admin/companies/{}", tenant.id))
        .acting_as(&owner)
        .form([("name", "Mine"), ("locale", "en")])
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn super_admins_can_create_a_company_with_the_owner_account_directly(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let mail = mail::fake();

    app.post("/admin/companies")
        .acting_as(&admin)
        .form([
            ("name", "Acme"),
            ("slug", "acme"),
            ("owner_email", "Owner@Example.com"),
            ("locale", "en"),
            ("owner_mode", "account"),
            ("owner_name", "Owner_One"),
            ("owner_username", "Owner_One"),
            ("owner_password", "a-chosen-password"),
        ])
        .await
        .assert_redirect();

    mail.assert_nothing_sent();
    let owner = User::query()
        .filter(User::email.eq("owner@example.com"))
        .first_or_fail()
        .await?;
    app.assert_database_has("tenant_users", json!({ "user_id": owner.id }))
        .await;

    app.post("/login")
        .form([("username", "owner_one"), ("password", "a-chosen-password")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&owner);

    Ok(())
}

#[laravel::test]
async fn a_direct_owner_needs_a_name(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;

    app.post("/admin/companies")
        .acting_as(&admin)
        .form([
            ("name", "Acme"),
            ("slug", "acme"),
            ("owner_email", "owner@example.com"),
            ("locale", "en"),
            ("owner_mode", "account"),
            ("owner_name", ""),
        ])
        .await
        .assert_invalid(&["owner_name"]);

    Ok(())
}

#[laravel::test]
async fn super_admins_can_add_members_without_invitations(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let staff = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq("Staff"))
        .first_or_fail()
        .await?;
    let mail = mail::fake();

    // A new account with a generated password.
    app.post(format!("/admin/companies/{}/members", tenant.id))
        .acting_as(&admin)
        .form([
            ("name", "Sara".to_owned()),
            ("username", "Sara".to_owned()),
            ("email", "Sara@Example.com".to_owned()),
            ("role_id", staff.id.to_string()),
        ])
        .await
        .assert_redirect();
    let sara = User::query()
        .filter(User::email.eq("sara@example.com"))
        .first_or_fail()
        .await?;
    app.assert_database_has(
        "tenant_users",
        json!({ "tenant_id": tenant.id, "user_id": sara.id, "role_id": staff.id }),
    )
    .await;

    // An existing account is attached to another company and keeps its password.
    let (other, _) = member_of_new_tenant(OWNER).await?;
    let other_staff = Role::query()
        .filter(Role::tenant_id.eq(other.id) & Role::name.eq("Staff"))
        .first_or_fail()
        .await?;
    app.post(format!("/admin/companies/{}/members", other.id))
        .acting_as(&admin)
        .form([
            ("name", "Ignored".to_owned()),
            ("username", "ignored".to_owned()),
            ("email", owner.email.clone()),
            ("role_id", other_staff.id.to_string()),
        ])
        .await
        .assert_redirect();
    app.post("/login")
        .form([("username", owner.username.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/dashboard");

    mail.assert_nothing_sent();

    Ok(())
}

#[laravel::test]
async fn members_cannot_be_added_twice_or_with_another_companys_role(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (other, _) = member_of_new_tenant(OWNER).await?;
    let own_staff = Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq("Staff"))
        .first_or_fail()
        .await?;
    let foreign_staff = Role::query()
        .filter(Role::tenant_id.eq(other.id) & Role::name.eq("Staff"))
        .first_or_fail()
        .await?;
    let url = format!("/admin/companies/{}/members", tenant.id);

    app.post(&url)
        .acting_as(&admin)
        .form([
            ("name", "Again".to_owned()),
            ("username", "again".to_owned()),
            ("email", owner.email.clone()),
            ("role_id", own_staff.id.to_string()),
        ])
        .await
        .assert_invalid(&["email"]);
    app.post(&url)
        .acting_as(&admin)
        .form([
            ("name", "Sara".to_owned()),
            ("username", "sara".to_owned()),
            ("email", "sara@example.com".to_owned()),
            ("role_id", foreign_staff.id.to_string()),
        ])
        .await
        .assert_invalid(&["role_id"]);
    app.post(&url)
        .acting_as(&admin)
        .form([
            ("name", "Sara".to_owned()),
            ("username", "sara".to_owned()),
            ("email", "sara@example.com".to_owned()),
            ("role_id", own_staff.id.to_string()),
            ("password", "short".to_owned()),
        ])
        .await
        .assert_invalid(&["password"]);

    Ok(())
}

#[laravel::test]
async fn only_super_admins_can_add_members_directly(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    app.post(format!("/admin/companies/{}/members", tenant.id))
        .acting_as(&owner)
        .form([
            ("name", "Sara"),
            ("username", "sara"),
            ("email", "sara@example.com"),
            ("role_id", "1"),
        ])
        .await
        .assert_not_found();

    Ok(())
}
