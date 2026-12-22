use app::actions;
use app::models::{Customer, Expense, Invoice, Module, OWNER, Permission, Project, ProjectStatus, Tenant, User};
use app::testing::{
    enable_module, final_invoice, in_tenant, join, member, member_of_new_tenant, member_with, proforma,
};
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use laravel::time::civil::date;
use serde_json::Value;

async fn contractor() -> laravel::Result<(Tenant, User, Project)> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    enable_module(&tenant, Module::Projects).await?;
    let project = project(&tenant).await?;

    Ok((tenant, owner, project))
}

async fn project(tenant: &Tenant) -> laravel::Result<Project> {
    in_tenant(tenant, || Project::factory().create()).await
}

async fn put_in(tenant: &Tenant, project: &Project, invoice: &Invoice) -> laravel::Result<()> {
    let mut invoice = invoice.clone();
    in_tenant(tenant, || async {
        update!(invoice {
            project_id: Some(project.id)
        })
        .await
    })
    .await?;

    Ok(())
}

async fn project_of(tenant: &Tenant, invoice: &Invoice) -> laravel::Result<Option<u64>> {
    Ok(in_tenant(tenant, || Invoice::find_or_fail(invoice.id))
        .await?
        .project_id)
}

fn invoice_form(customer_id: u64) -> Value {
    json!({
        "customer_id": customer_id,
        "issue_date": "2026-12-01",
        "items": [{ "description": "Banner", "unit_id": 1, "quantity": "1", "unit_price": "50" }],
    })
}

fn with_project(mut form: Value, project_id: Option<u64>) -> Value {
    form["project_id"] = json!(project_id);
    form
}

#[laravel::test]
async fn managers_keep_projects_from_start_to_finish(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    enable_module(&tenant, Module::Projects).await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;

    app.post("/projects")
        .acting_as(&owner)
        .json(json!({
            "name": "School event",
            "customer_id": customer.id,
            "starts_on": "2026-12-01",
            "ends_on": "2026-12-20",
            "agreed_price": "20000",
        }))
        .await
        .assert_redirect();

    let project = in_tenant(&tenant, || Project::query().first_or_fail()).await?;
    assert_eq!(project.name, "School event");
    assert_eq!(project.customer_id, Some(customer.id));
    assert_eq!(project.ends_on, Some(date(2026, 12, 20)));
    assert_eq!(project.agreed_price, Some(20_000_000));
    assert_eq!(project.status, ProjectStatus::Active);

    app.put(format!("/projects/{}", project.id))
        .acting_as(&owner)
        .json(json!({ "name": "Open day" }))
        .await
        .assert_redirect();
    let project = in_tenant(&tenant, || Project::find_or_fail(project.id)).await?;
    assert_eq!((project.name.as_str(), project.customer_id), ("Open day", None));

    app.post(format!("/projects/{}/completion", project.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    app.get("/projects")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("projects.data", 0);
    app.get("/projects?status=completed")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("projects.data.0.name", "Open day");

    app.delete(format!("/projects/{}/completion", project.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    app.delete(format!("/projects/{}", project.id))
        .acting_as(&owner)
        .await
        .assert_redirect_to("/projects");
    assert_eq!(in_tenant(&tenant, || Project::query().count()).await?, 0);

    Ok(())
}

#[laravel::test]
async fn projects_need_a_name_ordered_dates_and_an_active_customer(app: Application) -> laravel::Result<()> {
    let (tenant, owner, mut project) = contractor().await?;
    let archived = in_tenant(&tenant, || Customer::factory().archived().create()).await?;
    let form = json!({
        "name": "",
        "starts_on": "2026-12-20",
        "ends_on": "2026-12-01",
        "agreed_price": "0",
    });

    app.post("/projects")
        .acting_as(&owner)
        .json(form)
        .await
        .assert_invalid_messages(&[
            ("name", "required"),
            ("ends_on", "end_before_start"),
            ("agreed_price", "not_positive"),
        ]);
    app.post("/projects")
        .acting_as(&owner)
        .json(json!({ "name": "Archived", "customer_id": archived.id }))
        .await
        .assert_invalid_messages(&[("customer_id", "customer")]);

    in_tenant(&tenant, || async {
        update!(project {
            customer_id: Some(archived.id)
        })
        .await
    })
    .await?;
    app.put(format!("/projects/{}", project.id))
        .acting_as(&owner)
        .json(json!({ "name": "Kept", "customer_id": archived.id }))
        .await
        .assert_redirect();

    Ok(())
}

#[laravel::test]
async fn projects_need_their_module_and_permission(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    app.get("/projects").acting_as(&owner).await.assert_forbidden();

    enable_module(&tenant, Module::Projects).await?;
    let project = project(&tenant).await?;
    let staff = User::factory().create().await?;
    join(&tenant, &staff, "Staff").await?;
    let outsider = member_with(&tenant, &[Permission::InvoicesView]).await?;

    app.get("/projects").acting_as(&outsider).await.assert_forbidden();
    app.get(format!("/projects/{}", project.id))
        .acting_as(&outsider)
        .await
        .assert_forbidden();

    app.get(format!("/projects/{}", project.id))
        .acting_as(&staff)
        .await
        .assert_ok();
    app.post("/projects")
        .acting_as(&staff)
        .json(json!({ "name": "Mine" }))
        .await
        .assert_forbidden();
    app.put(format!("/projects/{}", project.id))
        .acting_as(&staff)
        .json(json!({ "name": "Mine" }))
        .await
        .assert_forbidden();
    app.post(format!("/projects/{}/completion", project.id))
        .acting_as(&staff)
        .await
        .assert_forbidden();
    app.delete(format!("/projects/{}", project.id))
        .acting_as(&staff)
        .await
        .assert_forbidden();

    Ok(())
}

#[laravel::test]
async fn a_project_adds_up_its_final_invoices_and_expenses(app: Application) -> laravel::Result<()> {
    let (tenant, owner, mut project) = contractor().await?;
    let cashier = member(&tenant, &owner).await?;
    in_tenant(&tenant, || async {
        update!(project {
            agreed_price: Some(100_000)
        })
        .await
    })
    .await?;

    let school = final_invoice(&tenant, &owner, 60_000).await?;
    let sponsor = final_invoice(&tenant, &owner, 15_000).await?;
    let quote = proforma(&tenant, &owner, 7_000).await?;
    let cancelled = final_invoice(&tenant, &owner, 9_000).await?;
    final_invoice(&tenant, &owner, 500_000).await?;
    for invoice in [&school, &sponsor, &quote, &cancelled] {
        put_in(&tenant, &project, invoice).await?;
    }
    in_tenant(&tenant, || async {
        actions::invoices::cancel(&cashier, &cancelled).await?;
        let payment = actions::invoices::NewPayment {
            amount: 20_000,
            paid_at: app::support::dates::today(),
            method: app::models::PaymentMethod::Cash,
            reference: None,
            register_id: None,
        };
        actions::invoices::record_payment(&cashier, &school, payment).await?;
        create!(Expense::factory() { amount: 30_000, project_id: Some(project.id) }).await?;
        create!(Expense::factory() { amount: 1_000 }).await
    })
    .await?;

    app.get(format!("/projects/{}", project.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("projects/Show")
        .equals("sales.invoiced", 75_000)
        .equals("sales.collected", 20_000)
        .equals("sales.balance", 55_000)
        .equals("sales.quoted", 7_000)
        .equals("sales.remaining", 25_000)
        .equals("spent", 30_000)
        .equals("profit.cash", -10_000)
        .equals("profit.accrual", 45_000)
        .has_count("by_customer", 2)
        .equals("by_customer.0.invoiced", 60_000)
        .equals("by_customer.0.collected", 20_000)
        .has_count("invoices", 4)
        .has_count("expenses", 1)
        .equals("can.delete", false);
    app.get("/projects")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("projects.data.0.invoiced", 75_000)
        .equals("projects.data.0.agreed_price", 100_000);
    app.get(format!("/invoices?project={}", project.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("invoices.total", 4);
    app.get(format!("/expenses?month=all&project={}", project.id))
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("total", 30_000);

    app.delete(format!("/projects/{}", project.id))
        .acting_as(&owner)
        .await
        .assert_forbidden();

    let viewer = member_with(&tenant, &[Permission::ProjectsView]).await?;
    app.get(format!("/projects/{}", project.id))
        .acting_as(&viewer)
        .await
        .assert_inertia()
        .equals("project.agreed_price", Value::Null)
        .equals("sales", Value::Null)
        .equals("spent", Value::Null)
        .equals("profit", Value::Null)
        .equals("invoices", Value::Null)
        .equals("expenses", Value::Null)
        .has_count("by_customer", 0);

    Ok(())
}

#[laravel::test]
async fn invoices_join_active_projects_and_keep_a_completed_one(app: Application) -> laravel::Result<()> {
    let (tenant, owner, project) = contractor().await?;
    let customer = in_tenant(&tenant, || Customer::factory().create()).await?;
    let completed = in_tenant(&tenant, || Project::factory().completed().create()).await?;
    let form = invoice_form(customer.id);

    app.post("/invoices")
        .acting_as(&owner)
        .json(with_project(form.clone(), Some(completed.id)))
        .await
        .assert_invalid_messages(&[("project_id", "project")]);
    app.post("/invoices")
        .acting_as(&owner)
        .json(with_project(form.clone(), Some(project.id)))
        .await
        .assert_redirect();
    let invoice = in_tenant(&tenant, || Invoice::query().first_or_fail()).await?;
    assert_eq!(invoice.project_id, Some(project.id));

    app.post(format!("/projects/{}/completion", project.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    let url = format!("/invoices/{}", invoice.id);
    app.put(&url)
        .acting_as(&owner)
        .json(with_project(form.clone(), Some(project.id)))
        .await
        .assert_redirect();
    assert_eq!(project_of(&tenant, &invoice).await?, Some(project.id));

    app.put(&url)
        .acting_as(&owner)
        .json(with_project(form, None))
        .await
        .assert_redirect();
    assert_eq!(project_of(&tenant, &invoice).await?, None);

    Ok(())
}

#[laravel::test]
async fn members_who_cannot_see_projects_leave_them_alone(app: Application) -> laravel::Result<()> {
    let (tenant, owner, project) = contractor().await?;
    let other = in_tenant(&tenant, || Project::factory().create()).await?;
    let clerk = member_with(
        &tenant,
        &[
            Permission::InvoicesView,
            Permission::InvoicesCreateEdit,
            Permission::ExpensesView,
            Permission::ExpensesManage,
        ],
    )
    .await?;
    let invoice = proforma(&tenant, &owner, 5_000).await?;
    put_in(&tenant, &project, &invoice).await?;
    let expense = in_tenant(&tenant, || create!(Expense::factory() { project_id: Some(project.id) })).await?;

    let form = invoice_form(invoice.customer_id);
    for form in [
        form.clone(),
        with_project(form.clone(), None),
        with_project(form, Some(other.id)),
    ] {
        app.put(format!("/invoices/{}", invoice.id))
            .acting_as(&clerk)
            .json(form)
            .await
            .assert_redirect();
        assert_eq!(project_of(&tenant, &invoice).await?, Some(project.id));
    }
    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&clerk)
        .json(json!({ "title": "Paint", "amount": "5", "spent_at": "2026-01-01", "project_id": other.id }))
        .await
        .assert_redirect();
    let expense = in_tenant(&tenant, || Expense::find_or_fail(expense.id)).await?;
    assert_eq!(
        (expense.title.as_str(), expense.project_id),
        ("Paint", Some(project.id))
    );

    app.put(format!("/invoices/{}/project", invoice.id))
        .acting_as(&clerk)
        .json(json!({ "project_id": null }))
        .await
        .assert_forbidden();
    app.get("/invoices")
        .acting_as(&clerk)
        .await
        .assert_inertia()
        .has_count("projects", 0);

    Ok(())
}

#[laravel::test]
async fn a_cancelled_invoice_can_still_change_project_but_nothing_else(app: Application) -> laravel::Result<()> {
    let (tenant, owner, project) = contractor().await?;
    let completed = in_tenant(&tenant, || Project::factory().completed().create()).await?;
    let cashier = member(&tenant, &owner).await?;
    let invoice = final_invoice(&tenant, &owner, 5_000).await?;
    in_tenant(&tenant, || actions::invoices::cancel(&cashier, &invoice)).await?;
    let url = format!("/invoices/{}/project", invoice.id);

    app.put(format!("/invoices/{}", invoice.id))
        .acting_as(&owner)
        .json(with_project(invoice_form(invoice.customer_id), Some(project.id)))
        .await
        .assert_forbidden();
    app.put(&url)
        .acting_as(&owner)
        .json(json!({ "project_id": completed.id }))
        .await
        .assert_invalid_messages(&[("project_id", "project")]);
    app.put(&url)
        .acting_as(&owner)
        .json(json!({ "project_id": project.id }))
        .await
        .assert_redirect();

    let moved = in_tenant(&tenant, || Invoice::find_or_fail(invoice.id)).await?;
    assert_eq!(moved.project_id, Some(project.id));
    assert_eq!(moved.total_amount, 5_000);

    Ok(())
}

#[laravel::test]
async fn expenses_join_projects_and_turning_the_module_off_keeps_the_link(app: Application) -> laravel::Result<()> {
    let (tenant, owner, project) = contractor().await?;
    let form = |project_id: &str| {
        [
            ("title", "Cement".to_owned()),
            ("amount", "10".to_owned()),
            ("spent_at", "2026-01-01".to_owned()),
            ("project_id", project_id.to_owned()),
        ]
    };

    app.post("/expenses")
        .acting_as(&owner)
        .form(form("999"))
        .await
        .assert_invalid_messages(&[("project_id", "project")]);
    app.post("/expenses")
        .acting_as(&owner)
        .form(form(&project.id.to_string()))
        .await
        .assert_redirect();
    let expense = in_tenant(&tenant, || Expense::query().first_or_fail()).await?;
    assert_eq!(expense.project_id, Some(project.id));

    enable_module(&tenant, Module::Pos).await?;
    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .form(form(""))
        .await
        .assert_redirect();
    let kept = in_tenant(&tenant, || Expense::find_or_fail(expense.id)).await?;
    assert_eq!(kept.project_id, Some(project.id));

    enable_module(&tenant, Module::Projects).await?;
    app.put(format!("/expenses/{}", expense.id))
        .acting_as(&owner)
        .form(form(""))
        .await
        .assert_redirect();
    let cleared = in_tenant(&tenant, || Expense::find_or_fail(expense.id)).await?;
    assert_eq!(cleared.project_id, None);

    Ok(())
}
