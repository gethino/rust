use laravel::auth::Authenticated;
use laravel::inertia::{self, Page, props};
use laravel::model::update;
use laravel::prelude::*;
use laravel::time::{Dates, ToSpan};
use serde::Serialize;

use crate::actions::reports::{self, MonthFigures};
use crate::http::handlers::invoices::InvoiceRow;
use crate::models::{Customer, Invoice, InvoiceStatus, Permission, Product, TenantUser, User};
use crate::support::dates;

const CHART_MONTHS: i32 = 6;
const CHART_YEARS: i32 = 6;

#[derive(Serialize)]
struct Sales {
    invoiced_month: i64,
    outstanding: i64,
    collected_month: i64,
    monthly: Vec<MonthTotal>,
    yearly: Vec<YearTotal>,
}

#[derive(Serialize)]
struct MonthTotal {
    month: String,
    total: i64,
}

#[derive(Serialize)]
struct YearTotal {
    year: String,
    total: i64,
}

#[laravel::auth::page(home)]
pub async fn show(user: Authenticated<User>, session: Session) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;

    let customers = if member.can_do(Permission::CustomersView) {
        Some(
            Customer::query()
                .filter(Customer::archived_at.is_null())
                .count()
                .await?,
        )
    } else {
        None
    };
    let products = if member.can_do(Permission::ProductsView) {
        Some(Product::query().filter(Product::is_active.eq(true)).count().await?)
    } else {
        None
    };
    let shows_figures = [
        Permission::ReportsViewSales,
        Permission::ExpensesView,
        Permission::ReportsViewProfitLoss,
    ]
    .into_iter()
    .any(|permission| member.can_do(permission));
    let monthly = if shows_figures {
        let this_month = dates::today().first_of_month();
        reports::monthly(this_month.minus((CHART_MONTHS - 1).months()), CHART_MONTHS).await?
    } else {
        Vec::new()
    };
    let current = monthly.last();

    let expenses_month = current
        .filter(|_| member.can_do(Permission::ExpensesView))
        .map(|month| month.expenses);
    let cash_profit_month = current
        .filter(|_| member.can_do(Permission::ReportsViewProfitLoss))
        .map(|month| month.collected - month.expenses);
    let invoices = if member.can_do(Permission::ReportsViewSales) {
        Some(sales(&monthly, member.can_do(Permission::PaymentsView)).await?)
    } else {
        None
    };
    let recent = if member.can_do(Permission::InvoicesView) {
        Some(recent_invoices().await?)
    } else {
        None
    };

    let page = inertia::render(
        "Dashboard",
        props! { customers, products, invoices, recent, expenses_month, cash_profit_month },
    );

    // A super admin looking around as this member must not use up their tour.
    if user.toured_at.is_some() || session.get::<u64>("impersonator_id").is_some() {
        return Ok(page);
    }

    let mut user = (*user).clone();
    update!(user {
        toured_at: laravel::now()
    })
    .await?;

    Ok(page.flash("first_visit", true))
}

/// This month's billing and collections, what's still owed, and the last six months and years of final invoices; gated by `reports.view_sales`.
async fn sales(monthly: &[MonthFigures], with_payments: bool) -> laravel::Result<Sales> {
    let current = monthly.last().expect("the chart has this month");

    let unpaid = Invoice::query().filter(Invoice::status.eq(InvoiceStatus::Final));
    let outstanding = unpaid.sum::<i64>(Invoice::total_amount).await?.unwrap_or(0)
        - unpaid.sum::<i64>(Invoice::amount_paid).await?.unwrap_or(0);

    let yearly = reports::yearly_invoiced(dates::today(), CHART_YEARS)
        .await?
        .into_iter()
        .map(|(year, total)| YearTotal { year, total })
        .collect();

    Ok(Sales {
        invoiced_month: current.invoiced,
        outstanding,
        collected_month: if with_payments { current.collected } else { 0 },
        monthly: monthly
            .iter()
            .map(|month| MonthTotal {
                month: month.key(),
                total: month.invoiced,
            })
            .collect(),
        yearly,
    })
}

async fn recent_invoices() -> laravel::Result<Vec<InvoiceRow>> {
    Ok(Invoice::query()
        .order_by(Invoice::issue_date.desc())
        .order_by(Invoice::id.desc())
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(InvoiceRow::from)
        .collect())
}
