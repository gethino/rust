use app::mail::Invitation;
use app::models::{OWNER, Role, Tenant, TenantInvitation, TenantUser, User};
use app::testing::member_of_new_tenant;
use laravel::mail;
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use laravel::url;

async fn role(tenant: &Tenant, name: &str) -> laravel::Result<Role> {
    Role::query()
        .filter(Role::tenant_id.eq(tenant.id) & Role::name.eq(name))
        .first_or_fail()
        .await
}

async fn invitation(tenant: &Tenant, email: &str, role_name: &str) -> laravel::Result<TenantInvitation> {
    let role = role(tenant, role_name).await?;

    create!(TenantInvitation {
        tenant_id: tenant.id,
        role_id: role.id,
        email,
        expires_at: laravel::now() + 7.days(),
    })
    .await
}

#[laravel::test]
async fn owners_can_invite_members(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let staff = role(&tenant, "Staff").await?;
    let mail = mail::fake();

    app.post("/settings/invitations")
        .acting_as(&owner)
        .form([
            ("email", "New@Example.com".to_owned()),
            ("role_id", staff.id.to_string()),
        ])
        .await
        .assert_redirect();

    app.assert_database_has(
        "tenant_invitations",
        json!({ "tenant_id": tenant.id, "email": "new@example.com" }),
    )
    .await;
    mail.assert_queued_where::<Invitation>(|queued| {
        queued.has_to("new@example.com") && queued.mailable().role_ar == "موظف" && queued.mailable().role_en == "Staff"
    });

    Ok(())
}

#[laravel::test]
async fn staff_cannot_invite(app: Application) -> laravel::Result<()> {
    let (tenant, user) = member_of_new_tenant("Staff").await?;
    let staff = role(&tenant, "Staff").await?;

    app.post("/settings/invitations")
        .acting_as(&user)
        .form([
            ("email", "new@example.com".to_owned()),
            ("role_id", staff.id.to_string()),
        ])
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn roles_from_another_tenant_cannot_be_invited_to(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;
    let (other, _) = member_of_new_tenant(OWNER).await?;
    let foreign = role(&other, "Staff").await?;

    app.post("/settings/invitations")
        .acting_as(&owner)
        .form([
            ("email", "new@example.com".to_owned()),
            ("role_id", foreign.id.to_string()),
        ])
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn existing_members_cannot_be_invited_again(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let staff = role(&tenant, "Staff").await?;

    app.post("/settings/invitations")
        .acting_as(&owner)
        .form([("email", owner.email.clone()), ("role_id", staff.id.to_string())])
        .await
        .assert_invalid(&["email"]);

    Ok(())
}

#[laravel::test]
async fn invitation_links_must_be_signed(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let invitation = invitation(&tenant, "new@example.com", "Staff").await?;

    app.get(format!("/invitations/{}", invitation.id))
        .await
        .assert_forbidden();

    app.get(&invitation.url()?)
        .await
        .assert_ok()
        .assert_inertia()
        .component("auth/AcceptInvitation")
        .equals("invitation.tenant", "Acme")
        .equals("hasAccount", false);

    Ok(())
}

#[laravel::test]
async fn new_people_accept_by_creating_an_account(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let invitation = invitation(&tenant, "new@example.com", "Staff").await?;
    let accept_url = url::temporary_signed_route(
        app::http::handlers::invitation_acceptances::store,
        invitation.expires_at,
        &invitation,
    )?;

    app.post(&accept_url)
        .form([
            ("name", "Sara"),
            ("username", "sara"),
            ("password", "correct-horse-battery"),
            ("password_confirmation", "correct-horse-battery"),
        ])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated();

    let user = User::query()
        .filter(User::email.eq("new@example.com"))
        .first_or_fail()
        .await?;
    assert!(
        TenantUser::query()
            .filter(TenantUser::tenant_id.eq(tenant.id) & TenantUser::user_id.eq(user.id))
            .exists()
            .await?
    );
    assert!(
        TenantInvitation::find_or_fail(invitation.id)
            .await?
            .accepted_at
            .is_some()
    );

    app.post(&accept_url)
        .form([("password", "correct-horse-battery")])
        .await
        .assert_invalid(&["password"]);

    Ok(())
}

#[laravel::test]
async fn existing_users_accept_with_their_password(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let (_, user) = member_of_new_tenant(OWNER).await?;
    let invitation = invitation(&tenant, &user.email, "Accountant").await?;
    let accept_url = url::temporary_signed_route(
        app::http::handlers::invitation_acceptances::store,
        invitation.expires_at,
        &invitation,
    )?;

    app.post(&accept_url)
        .form([("password", "wrong")])
        .await
        .assert_invalid(&["password"]);

    app.post(&accept_url)
        .form([("password", "password")])
        .await
        .assert_redirect_to("/dashboard")
        .assert_authenticated_as(&user);

    assert_eq!(
        TenantUser::query()
            .filter(TenantUser::user_id.eq(user.id))
            .count()
            .await?,
        2
    );

    Ok(())
}

#[laravel::test]
async fn expired_invitations_cannot_be_accepted(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let invitation = invitation(&tenant, "new@example.com", "Staff").await?;
    let accept_url = url::temporary_signed_route(
        app::http::handlers::invitation_acceptances::store,
        invitation.expires_at,
        &invitation,
    )?;

    app.travel(8.days());

    app.post(&accept_url).form([("name", "Sara")]).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn owners_can_resend_an_invitation(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let mut invitation = invitation(&tenant, "new@example.com", "Staff").await?;
    update!(invitation {
        expires_at: laravel::now() - 1.days()
    })
    .await?;
    let mail = mail::fake();

    app.post(format!("/settings/invitations/{}/resend", invitation.id))
        .acting_as(&owner)
        .await
        .assert_redirect();

    assert!(TenantInvitation::find_or_fail(invitation.id).await?.is_pending());
    mail.assert_queued_where::<Invitation>(|queued| queued.has_to("new@example.com"));

    Ok(())
}

#[laravel::test]
async fn invitations_of_other_tenants_or_accepted_ones_cannot_be_resent(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (other, _) = member_of_new_tenant(OWNER).await?;
    let foreign = invitation(&other, "new@example.com", "Staff").await?;
    let mut accepted = invitation(&tenant, "done@example.com", "Staff").await?;
    update!(accepted {
        accepted_at: laravel::now()
    })
    .await?;
    let mail = mail::fake();

    app.post(format!("/settings/invitations/{}/resend", foreign.id))
        .acting_as(&owner)
        .await
        .assert_not_found();
    app.post(format!("/settings/invitations/{}/resend", accepted.id))
        .acting_as(&owner)
        .await
        .assert_not_found();
    mail.assert_nothing_sent();

    Ok(())
}

#[laravel::test]
async fn staff_cannot_resend_invitations(app: Application) -> laravel::Result<()> {
    let (tenant, staff) = member_of_new_tenant("Staff").await?;
    let invitation = invitation(&tenant, "new@example.com", "Staff").await?;

    app.post(format!("/settings/invitations/{}/resend", invitation.id))
        .acting_as(&staff)
        .await
        .assert_forbidden();

    Ok(())
}
