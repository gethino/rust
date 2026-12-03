use laravel::inertia::{self, Page, props};
use laravel::time::civil::{self, Date};
use serde::Serialize;

use crate::http::handlers::invoices::InvoiceRow;
use crate::models::{Customer, Invoice, InvoiceStatus, Payment, Permission, Product, TenantUser};

const CHART_MONTHS: i32 = 6;

#[derive(Serialize)]
struct Sales {
    invoiced_month: i64,
    outstanding: i64,
    collected_month: i64,
    monthly: Vec<MonthTotal>,
    recent: Vec<InvoiceRow>,
}

#[derive(Serialize)]
struct MonthTotal {
    month: String,
    total: i64,
}

#[laravel::auth::page(home)]
pub async fn show() -> laravel::Result<Page> {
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
    let invoices = if member.can_do(Permission::InvoicesView) {
        Some(sales(member.can_do(Permission::PaymentsView)).await?)
    } else {
        None
    };

    Ok(inertia::render("Dashboard", props! { customers, products, invoices }))
}

/// This month's billing and collections, what's still owed, and the last six months of final invoices.
async fn sales(with_payments: bool) -> laravel::Result<Sales> {
    let this_month = laravel::time::today().first_of_month();

    let mut monthly = Vec::new();
    for back in (0..CHART_MONTHS).rev() {
        let start = months_before(this_month, back);
        monthly.push(MonthTotal {
            month: start.strftime("%Y-%m").to_string(),
            total: invoiced_between(start, months_before(start, -1)).await?,
        });
    }

    let unpaid = Invoice::query().filter(Invoice::status.eq(InvoiceStatus::Final));
    let outstanding = unpaid.sum::<i64>(Invoice::total_amount).await?.unwrap_or(0)
        - unpaid.sum::<i64>(Invoice::amount_paid).await?.unwrap_or(0);

    let collected_month = if with_payments {
        Payment::query()
            .filter(Payment::reversed_at.is_null())
            .filter(Payment::paid_at.ge(this_month) & Payment::paid_at.lt(months_before(this_month, -1)))
            .sum::<i64>(Payment::amount)
            .await?
            .unwrap_or(0)
    } else {
        0
    };

    let recent = Invoice::query()
        .order_by(Invoice::issue_date.desc())
        .order_by(Invoice::id.desc())
        .limit(5)
        .get()
        .await?
        .into_iter()
        .map(InvoiceRow::from)
        .collect();

    Ok(Sales {
        invoiced_month: monthly.last().map_or(0, |month| month.total),
        outstanding,
        collected_month,
        monthly,
        recent,
    })
}

async fn invoiced_between(start: Date, end: Date) -> laravel::Result<i64> {
    Ok(Invoice::query()
        .filter(Invoice::status.is_in([InvoiceStatus::Final, InvoiceStatus::Paid]))
        .filter(Invoice::issue_date.ge(start) & Invoice::issue_date.lt(end))
        .sum::<i64>(Invoice::total_amount)
        .await?
        .unwrap_or(0))
}

/// The first day of the month `months` before `first` (after it, when negative).
fn months_before(first: Date, months: i32) -> Date {
    let index = i32::from(first.year()) * 12 + i32::from(first.month()) - 1 - months;

    civil::date((index / 12) as i16, (index % 12 + 1) as i8, 1)
}
