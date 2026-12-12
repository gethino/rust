use app::models::{Customer, Expense, Invoice, Locale, OWNER, Payment, Permission, Tenant, User};
use app::testing::{in_tenant, member_of_new_tenant, member_with};
use laravel::model::{create, update};
use laravel::testing::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::date;

/// November 2026 in a business with two customers, as of November 20 in Tripoli:
///
/// | | Invoiced | Collected | Expenses |
/// | --- | --- | --- | --- |
/// | October | 50 (Alpha) | — | 30 rent |
/// | November | 100 (Alpha, on the 1st) + 20 (Beta) | 50 + 20 + 40 (on the 30th) | 30 rent + 5 fuel + 2 |
///
/// Not counted: Beta's cancelled 30 and proforma 999, and Alpha's reversed payment of 10.
async fn november(app: &Application) -> laravel::Result<(Tenant, User)> {
    app.travel_to("2026-11-20T10:00:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    let (alpha, beta) = in_tenant(&tenant, || async {
        let alpha = create!(Customer::factory() { name: "Alpha", company_name: None::<String> }).await?;
        let beta = create!(Customer::factory() { name: "Beta", company_name: "Beta Trading" }).await?;
        Ok::<_, laravel::Error>((alpha, beta))
    })
    .await?;

    let first = issue(app, (&tenant, &owner), &alpha, "2026-11-01", "100", true).await?;
    let october = issue(app, (&tenant, &owner), &alpha, "2026-10-31", "50", true).await?;
    let cancelled = issue(app, (&tenant, &owner), &beta, "2026-11-15", "30", true).await?;
    issue(app, (&tenant, &owner), &beta, "2026-11-10", "999", false).await?;
    let paid = issue(app, (&tenant, &owner), &beta, "2026-11-20", "20", true).await?;

    app.post(format!("/invoices/{cancelled}/cancellation"))
        .acting_as(&owner)
        .await
        .assert_redirect();
    for (invoice, amount, paid_at) in [
        (first, "10", "2026-11-05"),
        (first, "40", "2026-11-30"),
        (october, "50", "2026-11-02"),
        (paid, "20", "2026-11-20"),
    ] {
        app.travel_to(format!("{paid_at}T10:00:00Z").parse::<Timestamp>().unwrap());
        app.post(format!("/invoices/{invoice}/payments"))
            .acting_as(&owner)
            .json(json!({ "amount": amount, "paid_at": paid_at, "method": "cash" }))
            .await
            .assert_redirect();
    }
    app.travel_to("2026-11-20T10:00:00Z".parse::<Timestamp>().unwrap());
    let mistake = in_tenant(&tenant, || {
        Payment::query().filter(Payment::amount.eq(10_000)).first_or_fail()
    })
    .await?;
    app.post(format!("/payments/{}/reversal", mistake.id))
        .acting_as(&owner)
        .await
        .assert_redirect();

    in_tenant(&tenant, || async {
        create!(Expense::factory() { title: "October rent", category: "Rent", amount: 30_000, spent_at: date(2026, 10, 31) })
            .await?;
        create!(Expense::factory() { title: "Rent", category: "Rent", amount: 30_000, spent_at: date(2026, 11, 1) })
            .await?;
        create!(Expense::factory() { title: "Fuel", category: "Fuel", amount: 5_000, spent_at: date(2026, 11, 30) })
            .await?;
        create!(Expense::factory() { title: "Stamps", amount: 2_000, spent_at: date(2026, 11, 30) }).await?;
        Ok::<_, laravel::Error>(())
    })
    .await?;

    Ok((tenant, owner))
}

/// An invoice for `price` LYD issued on `date` through the form, finalized when `finalize`.
async fn issue(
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
async fn the_summary_counts_billed_invoices_and_kept_payments(app: Application) -> laravel::Result<()> {
    let (_, owner) = november(&app).await?;

    app.get("/reports/summary")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("reports/Summary")
        .equals(
            "period",
            json!({
                "period": "month", "month": "2026-11", "year": 2026,
                "from": "2026-11-01", "to": "2026-11-30", "label": "نوفمبر 2026",
            }),
        )
        .equals("invoiced", 120_000)
        .equals("collected", 110_000)
        .equals("invoice_count", 2)
        .equals("expenses", 37_000)
        .equals("months", serde_json::Value::Null);

    app.get("/reports/summary?period=year&year=2026")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("period.from", "2026-01-01")
        .equals("period.to", "2026-12-31")
        .equals("period.label", "2026")
        .equals("invoiced", 170_000)
        .has_count("months", 12)
        .equals(
            "months.0",
            json!({ "month": "2026-01", "invoiced": 0, "collected": 0, "expenses": 0 }),
        )
        .equals(
            "months.9",
            json!({ "month": "2026-10", "invoiced": 50_000, "collected": 0, "expenses": 30_000 }),
        )
        .equals(
            "months.10",
            json!({ "month": "2026-11", "invoiced": 120_000, "collected": 110_000, "expenses": 37_000 }),
        );

    app.get("/reports/summary?period=custom&from=2026-11-02&to=2026-11-20")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("period.period", "custom")
        .equals("period.label", "2026-11-02 – 2026-11-20")
        .equals("invoiced", 20_000)
        .equals("collected", 70_000);

    Ok(())
}

#[laravel::test]
async fn sales_viewers_see_the_summary_without_expenses(app: Application) -> laravel::Result<()> {
    let (tenant, _) = november(&app).await?;
    let seller = member_with(&tenant, &[Permission::ReportsViewSales]).await?;

    app.get("/reports/summary?period=year&year=2026")
        .acting_as(&seller)
        .await
        .assert_inertia()
        .equals("invoiced", 170_000)
        .equals("expenses", serde_json::Value::Null)
        .equals("months.10.expenses", serde_json::Value::Null);

    Ok(())
}

#[laravel::test]
async fn bad_periods_fall_back_to_this_month_in_libya(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;
    // 00:30 on December 1 in Tripoli.
    app.travel_to("2026-11-30T22:30:00Z".parse::<Timestamp>().unwrap());

    for query in [
        "",
        "?period=month&month=2026-13",
        "?period=weekly",
        "?period=custom&from=2026-11-20&to=2026-11-02",
        "?period=custom&from=2025-01-01&to=2026-01-02",
        "?period=custom&from=2026-11-01",
    ] {
        app.get(format!("/reports/summary{query}"))
            .acting_as(&owner)
            .await
            .assert_inertia()
            .equals("period.period", "month")
            .equals("period.from", "2026-12-01")
            .equals("period.to", "2026-12-31");
    }

    app.get("/reports/summary?period=year&year=oops")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("period.from", "2026-01-01");
    app.get("/reports/summary?period=custom&from=2028-01-01&to=2028-12-31")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .equals("period.period", "custom");

    Ok(())
}

#[laravel::test]
async fn the_last_representable_year_still_reports(app: Application) -> laravel::Result<()> {
    let (_, owner) = member_of_new_tenant(OWNER).await?;

    for report in ["summary", "profit-loss"] {
        for query in ["?period=year&year=9999", "?period=month&month=9999-12"] {
            app.get(format!("/reports/{report}{query}"))
                .acting_as(&owner)
                .await
                .assert_inertia()
                .equals("period.to", "9999-12-31");
            app.get(format!("/reports/{report}/pdf{query}"))
                .acting_as(&owner)
                .await
                .assert_ok();
        }
    }

    Ok(())
}

#[laravel::test]
async fn the_customer_report_ranks_customers_by_sales(app: Application) -> laravel::Result<()> {
    let (_, owner) = november(&app).await?;

    app.get("/reports/customers")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("reports/Customers")
        .has_count("rows", 2)
        .satisfies("rows.0", |row: serde_json::Value| {
            row["name"] == "Alpha"
                && row["company_name"].is_null()
                && row["invoice_count"] == 1
                && row["invoiced"] == 100_000
                && row["collected"] == 90_000
                && row["balance"] == 60_000
        })
        .satisfies("rows.1", |row: serde_json::Value| {
            row["name"] == "Beta"
                && row["company_name"] == "Beta Trading"
                && row["invoiced"] == 20_000
                && row["collected"] == 20_000
                && row["balance"] == 0
        })
        .equals(
            "totals",
            json!({ "invoice_count": 2, "invoiced": 120_000, "collected": 110_000, "balance": 60_000 }),
        );

    app.get("/reports/customers?period=month&month=2026-09")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("rows", 0)
        .equals("totals.invoiced", 0);

    Ok(())
}

#[laravel::test]
async fn the_ledger_lists_money_in_and_out_with_a_running_balance(app: Application) -> laravel::Result<()> {
    let (_, owner) = november(&app).await?;

    let flow = |entries: Vec<serde_json::Value>| -> Vec<(String, String, i64, i64)> {
        entries
            .iter()
            .map(|entry| {
                (
                    entry["kind"].as_str().unwrap_or_default().to_owned(),
                    entry["date"].as_str().unwrap_or_default().to_owned(),
                    entry["amount"].as_i64().unwrap_or_default(),
                    entry["balance"].as_i64().unwrap_or_default(),
                )
            })
            .collect()
    };
    let expected: Vec<(String, String, i64, i64)> = [
        ("out", "2026-11-01", 30_000, -30_000),
        ("in", "2026-11-02", 50_000, 20_000),
        ("in", "2026-11-20", 20_000, 40_000),
        ("in", "2026-11-30", 40_000, 80_000),
        ("out", "2026-11-30", 5_000, 75_000),
        ("out", "2026-11-30", 2_000, 73_000),
    ]
    .into_iter()
    .map(|(kind, date, amount, balance)| (kind.to_owned(), date.to_owned(), amount, balance))
    .collect();

    app.get("/reports/ledger")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("reports/Ledger")
        .satisfies("entries", |entries: Vec<serde_json::Value>| flow(entries) == expected)
        .has_count("entries", 6)
        .equals("entries.1.customer_name", "Alpha")
        .equals("entries.1.method", "cash")
        .satisfies("entries.1.invoice_number", |number: String| number.starts_with("INV-"))
        .equals("entries.4.title", "Fuel")
        .equals("entries.4.category", "Fuel")
        .equals("totals", json!({ "in": 110_000, "out": 37_000, "net": 73_000 }))
        .equals("truncated", false);

    Ok(())
}

#[laravel::test]
async fn a_long_ledger_lists_the_first_2000_entries(app: Application) -> laravel::Result<()> {
    app.travel_to("2026-11-20T10:00:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || {
        Expense::factory()
            .count(2001)
            .state(|expense, _| expense.amount(1_000).spent_at(date(2026, 11, 2)))
            .create()
    })
    .await?;

    app.get("/reports/ledger")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("entries", 2000)
        .equals("entries.1999.balance", -2_000_000)
        .equals("totals.out", 2_001_000)
        .equals("truncated", true);

    Ok(())
}

#[laravel::test]
async fn profit_and_loss_compares_cash_and_accrual(app: Application) -> laravel::Result<()> {
    let (_, owner) = november(&app).await?;

    app.get("/reports/profit-loss")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("reports/ProfitLoss")
        .equals("invoiced", 120_000)
        .equals("collected", 110_000)
        .equals("expenses", 37_000)
        .equals("cash_profit", 73_000)
        .equals("accrual_profit", 83_000)
        .equals(
            "categories",
            json!([
                { "category": "Rent", "total": 30_000 },
                { "category": "Fuel", "total": 5_000 },
                { "category": null, "total": 2_000 },
            ]),
        )
        .equals("months", serde_json::Value::Null);

    app.get("/reports/profit-loss?period=year&year=2026")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .has_count("months", 12)
        .equals(
            "months.9",
            json!({
                "month": "2026-10", "invoiced": 50_000, "collected": 0, "expenses": 30_000,
                "cash_profit": -30_000, "accrual_profit": 20_000,
            }),
        )
        .equals("cash_profit", 110_000 - 67_000);

    Ok(())
}

#[laravel::test]
async fn each_report_needs_its_permission(app: Application) -> laravel::Result<()> {
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    let seller = member_with(&tenant, &[Permission::ReportsViewSales]).await?;
    let accountant = member_with(&tenant, &[Permission::ReportsViewProfitLoss]).await?;
    let clerk = member_with(&tenant, &[Permission::InvoicesView]).await?;

    for (member, allowed) in [
        (&seller, &["summary", "customers", "unpaid"][..]),
        (&accountant, &["ledger", "profit-loss"][..]),
    ] {
        app.get("/reports")
            .acting_as(member)
            .await
            .assert_inertia()
            .component("reports/Index");

        for report in ["summary", "customers", "unpaid", "ledger", "profit-loss"] {
            let page = app.get(format!("/reports/{report}")).acting_as(member).await;
            let pdf = app.get(format!("/reports/{report}/pdf")).acting_as(member).await;
            if allowed.contains(&report) {
                page.assert_ok();
                pdf.assert_ok();
            } else {
                page.assert_forbidden();
                pdf.assert_forbidden();
            }
        }
    }

    app.get("/reports").acting_as(&clerk).await.assert_forbidden();
    app.get("/reports/summary").acting_as(&clerk).await.assert_forbidden();
    app.get("/reports/annual/pdf")
        .acting_as(&seller)
        .await
        .assert_not_found();

    Ok(())
}

#[laravel::test]
async fn every_report_prints_in_arabic_and_english(app: Application) -> laravel::Result<()> {
    let (tenant, owner) = november(&app).await?;

    for locale in [Locale::Ar, Locale::En] {
        let mut tenant = Tenant::find_or_fail(tenant.id).await?;
        update!(tenant { locale }).await?;

        for report in ["summary", "customers", "unpaid", "ledger", "profit-loss"] {
            for period in ["", "?period=year&year=2026"] {
                let response = app
                    .get(format!("/reports/{report}/pdf{period}"))
                    .acting_as(&owner)
                    .await;
                response
                    .assert_ok()
                    .assert_header("content-type", "application/pdf")
                    .assert_header_contains("content-disposition", "inline; filename=\"");
                assert!(response.text().starts_with("%PDF"), "{report} {locale:?}");
            }
        }
    }

    app.get("/reports/ledger/pdf?period=custom&from=2026-11-02&to=2026-11-20")
        .acting_as(&owner)
        .await
        .assert_header(
            "content-disposition",
            "inline; filename=\"ledger-2026-11-02_2026-11-20.pdf\"",
        );

    Ok(())
}

#[laravel::test]
async fn the_unpaid_report_lists_what_is_still_owed_by_age(app: Application) -> laravel::Result<()> {
    let (_, owner) = november(&app).await?;

    app.get("/reports/unpaid")
        .acting_as(&owner)
        .await
        .assert_inertia()
        .component("reports/Unpaid")
        .has_count("rows", 1)
        .satisfies("rows.0", |row: serde_json::Value| {
            row["customer"] == "Alpha"
                && row["issue_date"] == "2026-11-01"
                && row["total"] == 100_000
                && row["paid"] == 40_000
                && row["balance"] == 60_000
                && row["days_overdue"] == 19
                && row["age"] == "days1_to30"
        })
        .satisfies("ages", |ages: serde_json::Value| {
            ages[0]["balance"] == 0 && ages[1]["balance"] == 60_000 && ages[1]["count"] == 1 && ages[3]["count"] == 0
        })
        .equals("balance", json!(60_000));

    Ok(())
}
