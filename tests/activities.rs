use app::models::{Activity, OWNER, User};
use app::testing::{final_invoice, member, member_of_new_tenant};
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;

async fn actions_in(tenant_id: u64) -> laravel::Result<Vec<String>> {
    Ok(Activity::query()
        .filter(Activity::tenant_id.eq(tenant_id))
        .order_by(Activity::id)
        .get()
        .await?
        .into_iter()
        .map(|entry| entry.action)
        .collect())
}

#[laravel::test]
async fn money_actions_are_recorded_with_who_and_what(app: Application) -> laravel::Result<()> {
    app.travel_to("2026-11-20T10:00:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 100_000).await?;

    app.post(format!("/invoices/{}/payments", invoice.id))
        .acting_as(&owner)
        .form([("amount", "40"), ("method", "cash"), ("paid_at", "2026-11-20")])
        .await
        .assert_redirect();

    let entry = Activity::query()
        .filter(Activity::tenant_id.eq(tenant.id) & Activity::action.eq("payment.recorded"))
        .first_or_fail()
        .await?;
    assert_eq!(entry.user_id, Some(owner.id));
    assert_eq!(entry.subject_type.as_deref(), Some("invoice"));
    assert_eq!(entry.subject_id, Some(invoice.id));
    assert_eq!(entry.subject_label.as_deref(), Some(invoice.number()));
    assert_eq!(entry.detail.as_deref(), Some("40.000"));

    Ok(())
}

#[laravel::test]
async fn sign_ins_and_password_changes_are_recorded(app: Application) -> laravel::Result<()> {
    let (_, user) = member_of_new_tenant(OWNER).await?;

    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "nope")])
        .await
        .assert_invalid(&["email"]);
    app.post("/login")
        .form([("email", user.email.as_str()), ("password", "password")])
        .await
        .assert_redirect_to("/");
    app.put("/account/password")
        .acting_as(&user)
        .form([
            ("current_password", "password"),
            ("password", "a-new-password"),
            ("password_confirmation", "a-new-password"),
        ])
        .await
        .assert_redirect();

    let entries = Activity::query().order_by(Activity::id).get().await?;
    let seen: Vec<_> = entries.iter().map(|entry| entry.action.as_str()).collect();
    assert!(seen.ends_with(&["login.failed", "login", "password.changed"]));
    assert_eq!(entries[entries.len() - 3].detail.as_deref(), Some(user.email.as_str()));
    assert_eq!(entries[entries.len() - 1].user_id, Some(user.id));

    Ok(())
}

#[laravel::test]
async fn owners_see_only_their_companys_activity(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (other, other_owner) = member_of_new_tenant(OWNER).await?;
    app.post("/expenses")
        .acting_as(&owner)
        .form([("title", "Rent"), ("amount", "10"), ("spent_at", "2026-11-20")])
        .await
        .assert_redirect();
    app.post("/expenses")
        .acting_as(&other_owner)
        .form([("title", "Fuel"), ("amount", "5"), ("spent_at", "2026-11-20")])
        .await
        .assert_redirect();

    assert_eq!(actions_in(tenant.id).await?, ["expense.created"]);
    assert_eq!(actions_in(other.id).await?, ["expense.created"]);

    app.get("/settings/activity")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .component("settings/Activity")
        .equals("rows.0.subjectLabel", "Rent")
        .missing("rows.1");

    Ok(())
}

#[laravel::test]
async fn staff_cannot_read_the_activity_log(app: Application) -> laravel::Result<()> {
    let (_, staff) = member_of_new_tenant("Staff").await?;

    app.get("/settings/activity").acting_as(&staff).await.assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn the_log_is_paged_newest_first(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    for n in 0..55 {
        create!(Activity {
            tenant_id: tenant.id,
            user_id: owner.id,
            action: "expense.created",
            subject_label: format!("E{n}"),
            created_at: laravel::now(),
        })
        .await?;
    }

    app.get("/settings/activity")
        .acting_as(&owner)
        .await
        .assert_ok()
        .assert_inertia()
        .equals("rows.0.subjectLabel", "E54")
        .has("rows.49")
        .missing("rows.50");
    let oldest_shown = Activity::query()
        .filter(Activity::subject_label.eq("E5"))
        .first_or_fail()
        .await?;

    app.get(format!("/settings/activity?before={}", oldest_shown.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("rows.0.subjectLabel", "E4")
        .missing("rows.5")
        .equals("nextBefore", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn super_admins_see_platform_activity_and_impersonation_is_attributed(app: Application) -> laravel::Result<()> {
    let admin = User::factory().super_admin().create().await?;
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;

    let membership = member(&tenant, &owner).await?;
    let response = app
        .post(format!(
            "/admin/companies/{}/members/{}/impersonation",
            tenant.id, membership.id
        ))
        .acting_as(&admin)
        .await;
    response.assert_redirect();
    app.post("/expenses")
        .acting_as(&owner)
        .with_cookies_from(&response)
        .form([("title", "Rent"), ("amount", "10"), ("spent_at", "2026-11-20")])
        .await
        .assert_redirect();

    let seen = actions_in(tenant.id).await?;
    assert!(seen.contains(&"impersonation.started".to_owned()));
    let entry = Activity::query()
        .filter(Activity::action.eq("expense.created"))
        .first_or_fail()
        .await?;
    assert_eq!(entry.user_id, Some(owner.id));
    assert_eq!(entry.impersonator_id, Some(admin.id));

    app.get("/admin/activity")
        .acting_as(&admin)
        .await
        .assert_ok()
        .assert_inertia()
        .component("admin/Activity");
    app.get("/admin/activity").acting_as(&owner).await.assert_not_found();

    Ok(())
}

#[laravel::test]
async fn a_records_history_is_hidden_until_requested_and_scoped_to_it(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let invoice = final_invoice(&tenant, &owner, 100_000).await?;
    let other = final_invoice(&tenant, &owner, 50_000).await?;
    for (target, amount) in [(&invoice, "10"), (&invoice, "20"), (&other, "5")] {
        app.post(format!("/invoices/{}/payments", target.id))
            .acting_as(&owner)
            .form([("amount", amount), ("method", "cash"), ("paid_at", "2026-11-20")])
            .await
            .assert_redirect();
    }

    // Another company's invoice with the same id must not leak in.
    let (other_tenant, other_owner) = member_of_new_tenant(OWNER).await?;
    let foreign = final_invoice(&other_tenant, &other_owner, 1_000).await?;
    assert_eq!(foreign.id, invoice.id);
    app.post(format!("/invoices/{}/payments", foreign.id))
        .acting_as(&other_owner)
        .form([("amount", "1"), ("method", "cash"), ("paid_at", "2026-11-20")])
        .await
        .assert_redirect();

    let page = app
        .get(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .await
        .assert_inertia();
    page.missing("activity");
    page.reload_only(&["activity"])
        .await
        .has_count("activity", 2)
        .equals("activity.0.detail", "20.000")
        .equals("activity.1.detail", "10.000");

    Ok(())
}

#[laravel::test]
async fn customers_products_and_expenses_show_their_own_history(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.post("/customers")
        .acting_as(&owner)
        .form([("kind", "person"), ("name", "Sara"), ("phone", "0912345678")])
        .await
        .assert_redirect();
    let customer = Activity::query()
        .filter(Activity::action.eq("customer.created"))
        .first_or_fail()
        .await?;
    assert_eq!(customer.subject_label.as_deref(), Some("Sara"));

    let page = app
        .get(format!("/customers/{}", customer.subject_id.unwrap()))
        .acting_as(&owner)
        .await
        .assert_inertia();
    page.missing("activity");
    page.reload_only(&["activity"])
        .await
        .has_count("activity", 1)
        .equals("activity.0.action", "customer.created");

    app.post("/products")
        .acting_as(&owner)
        .form([
            ("name", "Ceramic tiles"),
            ("product_type", "product"),
            ("unit_id", "6"),
            ("default_price", "12.5"),
        ])
        .await
        .assert_redirect();
    app.post("/expenses")
        .acting_as(&owner)
        .form([("title", "Rent"), ("amount", "10"), ("spent_at", "2026-11-20")])
        .await
        .assert_redirect();

    let product = Activity::query()
        .filter(Activity::action.eq("product.created"))
        .first_or_fail()
        .await?;
    assert_eq!(product.subject_label.as_deref(), Some("Ceramic tiles"));

    for (action, path) in [("expense.created", "expenses")] {
        let entry = Activity::query()
            .filter(Activity::action.eq(action))
            .first_or_fail()
            .await?;
        let page = app
            .get(format!("/{path}/{}/edit", entry.subject_id.unwrap()))
            .acting_as(&owner)
            .await
            .assert_inertia();
        page.missing("activity");
        page.reload_only(&["activity"])
            .await
            .has_count("activity", 1)
            .equals("activity.0.action", action);
    }

    Ok(())
}

#[laravel::test]
async fn pruning_drops_old_sign_in_noise_and_keeps_everything_else(_app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let long_ago = (laravel::now() - 120.days()).timestamp();
    let recent = (laravel::now() - 10.days()).timestamp();
    for (action, at) in [
        ("login", long_ago),
        ("login.failed", long_ago),
        ("login", recent),
        ("invoice.finalized", long_ago),
    ] {
        create!(Activity {
            tenant_id: tenant.id,
            user_id: owner.id,
            action,
            created_at: at,
        })
        .await?;
    }

    assert_eq!(app::activity::prune().await?, 2);

    let left = Activity::query()
        .filter(Activity::tenant_id.eq(tenant.id))
        .count()
        .await?;
    assert_eq!(left, 2);

    Ok(())
}
