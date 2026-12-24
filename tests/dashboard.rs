use std::sync::Arc;
use std::sync::atomic::{AtomicUsize, Ordering};

use app::models::{Customer, Expense, Invoice, OWNER, Payment, Permission, Product, Tenant, User};
use app::testing::{final_invoice, in_tenant, member_of_new_tenant, member_with, proforma};
use laravel::db;
use laravel::model::create;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::date;
use serde_json::json;

#[laravel::test]
async fn the_dashboard_counts_active_customers_and_products(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || async {
        Customer::factory().count(2).create().await?;
        Customer::factory().archived().create().await?;
        Product::factory().create().await?;
        Product::factory().inactive().create().await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("Dashboard")
        .equals("customers", 2)
        .equals("products", 1);

    Ok(())
}

#[laravel::test]
async fn the_dashboard_hides_counts_a_member_may_not_view(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let member = member_with(&tenant, &[]).await?;
    let figure_queries = Arc::new(AtomicUsize::new(0));
    db::listen({
        let figure_queries = figure_queries.clone();
        move |query| {
            let sql = query.sql.to_lowercase();
            if ["invoices", "payments", "expenses"]
                .iter()
                .any(|table| sql.contains(table))
            {
                figure_queries.fetch_add(1, Ordering::Relaxed);
            }
        }
    });

    app.get("/dashboard")
        .acting_as(&member)
        .await
        .assert_inertia()
        .equals("customers", serde_json::Value::Null)
        .equals("products", serde_json::Value::Null)
        .equals("invoices", serde_json::Value::Null)
        .equals("expenses_month", serde_json::Value::Null)
        .equals("cash_profit_month", serde_json::Value::Null);
    assert_eq!(figure_queries.load(Ordering::Relaxed), 0);

    Ok(())
}

#[laravel::test]
async fn the_dashboard_sums_this_months_sales_and_whats_owed(app: Application) -> laravel::Result<()> {
    // 00:30 on January 10 in Tripoli: the chart reaches back into last year.
    app.travel_to("2027-01-09T22:30:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let paid = final_invoice(&tenant, &owner, 30_000).await?;
    let unpaid = final_invoice(&tenant, &owner, 20_000).await?;
    let draft = proforma(&tenant, &owner, 99_000).await?;
    let customer = in_tenant(&tenant, || Customer::find_or_fail(draft.customer_id)).await?;
    let december = invoice_issued(&app, (&tenant, &owner), &customer, "2026-12-15", "40", true).await?;
    invoice_issued(&app, (&tenant, &owner), &customer, "2020-01-15", "1", false).await?;

    for (invoice, amount, paid_at) in [
        (paid.id, "30", "2027-01-10"),
        (unpaid.id, "5", "2027-01-01"),
        (unpaid.id, "3", "2027-01-02"),
        (december, "10", "2026-12-31"),
    ] {
        app.post(format!("/invoices/{invoice}/payments"))
            .acting_as(&owner)
            .json(json!({ "amount": amount, "paid_at": paid_at, "method": "cash" }))
            .await
            .assert_redirect();
    }
    let mistake = in_tenant(&tenant, || {
        Payment::query().filter(Payment::amount.eq(3_000)).first_or_fail()
    })
    .await?;
    app.post(format!("/payments/{}/reversal", mistake.id))
        .acting_as(&owner)
        .await
        .assert_redirect();
    in_tenant(&tenant, || async {
        create!(Expense::factory() { amount: 12_000, spent_at: date(2027, 1, 1) }).await?;
        create!(Expense::factory() { amount: 99_000, spent_at: date(2026, 12, 31) }).await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("invoices.invoiced_month", 50_000)
        .equals("invoices.outstanding", 15_000 + 30_000)
        .equals("invoices.collected_month", 35_000)
        .has_count("invoices.monthly", 6)
        .equals("invoices.monthly.0", json!({ "month": "2026-08", "total": 0 }))
        .equals("invoices.monthly.4", json!({ "month": "2026-12", "total": 40_000 }))
        .equals("invoices.monthly.5", json!({ "month": "2027-01", "total": 50_000 }))
        .has_count("invoices.yearly", 6)
        .equals("invoices.yearly.4", json!({ "year": "2026", "total": 40_000 }))
        .equals("invoices.yearly.5", json!({ "year": "2027", "total": 50_000 }))
        .has_count("recent", 5)
        .equals("recent.4.issue_date", "2020-01-15")
        .equals("expenses_month", 12_000)
        .equals("cash_profit_month", 35_000 - 12_000);

    let clerk = member_with(&tenant, &[Permission::InvoicesView]).await?;
    app.get("/dashboard")
        .acting_as(&clerk)
        .await
        .assert_inertia()
        .equals("invoices", serde_json::Value::Null)
        .has_count("recent", 5)
        .equals("expenses_month", serde_json::Value::Null)
        .equals("cash_profit_month", serde_json::Value::Null);

    let seller = member_with(&tenant, &[Permission::ReportsViewSales]).await?;
    app.get("/dashboard")
        .acting_as(&seller)
        .await
        .assert_inertia()
        .equals("invoices.invoiced_month", 50_000)
        .equals("invoices.collected_month", 0)
        .equals("recent", serde_json::Value::Null)
        .equals("expenses_month", serde_json::Value::Null)
        .equals("cash_profit_month", serde_json::Value::Null);

    let bookkeeper = member_with(&tenant, &[Permission::ExpensesView]).await?;
    app.get("/dashboard")
        .acting_as(&bookkeeper)
        .await
        .assert_inertia()
        .equals("invoices", serde_json::Value::Null)
        .equals("expenses_month", 12_000)
        .equals("cash_profit_month", serde_json::Value::Null);

    let analyst = member_with(&tenant, &[Permission::ReportsViewProfitLoss]).await?;
    app.get("/dashboard")
        .acting_as(&analyst)
        .await
        .assert_inertia()
        .equals("invoices", serde_json::Value::Null)
        .equals("expenses_month", serde_json::Value::Null)
        .equals("cash_profit_month", 35_000 - 12_000);

    Ok(())
}

/// An invoice for `price` LYD issued on `date` through the form, finalized when `finalize`.
async fn invoice_issued(
    app: &Application,
    (tenant, owner): (&Tenant, &User),
    customer: &Customer,
    date: &str,
    price: &str,
    finalize: bool,
) -> laravel::Result<u64> {
    app.post("/invoices")
        .acting_as(owner)
        .json(json!({
            "customer_id": customer.id,
            "issue_date": date,
            "items": [{ "description": "Goods", "unit_id": 1, "quantity": "1", "unit_price": price }],
        }))
        .await
        .assert_redirect();
    let invoice = in_tenant(tenant, || Invoice::query().order_by(Invoice::id.desc()).first_or_fail()).await?;
    if finalize {
        app.post(format!("/invoices/{}/finalization", invoice.id))
            .acting_as(owner)
            .await
            .assert_redirect();
    }

    Ok(invoice.id)
}

#[laravel::test]
async fn the_dashboard_tour_starts_by_itself_only_on_the_first_visit(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .flash("first_visit", true);

    let owner = User::find_or_fail(owner.id).await?;
    assert!(owner.toured_at.is_some());
    app.get("/dashboard")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .missing_flash("first_visit");

    Ok(())
}

#[laravel::test]
async fn impersonating_a_member_does_not_use_up_their_tour(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    app.get("/dashboard")
        .acting_as(&owner)
        .with_session(json!({ "impersonator_id": owner.id + 1 }))
        .await
        .assert_inertia()
        .missing_flash("first_visit");

    assert!(User::find_or_fail(owner.id).await?.toured_at.is_none());

    Ok(())
}
