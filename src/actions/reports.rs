//! The money figures the reports and the dashboard share, over inclusive date ranges, in dirhams. Run on the
//! tenant's connection. Invoiced counts final and paid invoices by issue date; collected counts payments that
//! weren't reversed by payment date; expenses count by the day they were spent.

use std::collections::HashMap;

use laravel::db;
use laravel::time::civil::Date;
use laravel::time::{Dates, ToSpan};

use crate::models::{Expense, Invoice, InvoiceStatus, Payment};

pub const BILLED: [InvoiceStatus; 2] = [InvoiceStatus::Final, InvoiceStatus::Paid];

/// One calendar month's figures.
pub struct MonthFigures {
    /// The month's first day.
    pub month: Date,
    pub invoiced: i64,
    pub collected: i64,
    pub expenses: i64,
}

impl MonthFigures {
    pub fn key(&self) -> String {
        self.month.strftime("%Y-%m").to_string()
    }
}

pub async fn invoiced(from: Date, to: Date) -> laravel::Result<i64> {
    Ok(Invoice::query()
        .filter(Invoice::status.is_in(BILLED))
        .filter(Invoice::issue_date.ge(from) & Invoice::issue_date.le(to))
        .sum::<i64>(Invoice::total_amount)
        .await?
        .unwrap_or(0))
}

pub async fn invoice_count(from: Date, to: Date) -> laravel::Result<u64> {
    Invoice::query()
        .filter(Invoice::status.is_in(BILLED))
        .filter(Invoice::issue_date.ge(from) & Invoice::issue_date.le(to))
        .count()
        .await
}

pub async fn collected(from: Date, to: Date) -> laravel::Result<i64> {
    Ok(Payment::query()
        .filter(Payment::reversed_at.is_null())
        .filter(Payment::paid_at.ge(from) & Payment::paid_at.le(to))
        .sum::<i64>(Payment::amount)
        .await?
        .unwrap_or(0))
}

pub async fn spent(from: Date, to: Date) -> laravel::Result<i64> {
    Ok(Expense::query()
        .filter(Expense::spent_at.ge(from) & Expense::spent_at.le(to))
        .sum::<i64>(Expense::amount)
        .await?
        .unwrap_or(0))
}

/// Each month's figures from `first`'s month through `count` months, oldest first; months without activity are zero.
pub async fn monthly(first: Date, count: i32) -> laravel::Result<Vec<MonthFigures>> {
    let from = first.first_of_month();
    let to = from.plus((count - 1).months()).last_of_month();

    let invoiced = month_totals(db::query!(
        "SELECT strftime('%Y-%m', issue_date) AS month, SUM(total_amount) AS total FROM invoices
         WHERE status IN ('final', 'paid') AND issue_date >= {from} AND issue_date <= {to} GROUP BY month"
    ))
    .await?;
    let collected = month_totals(db::query!(
        "SELECT strftime('%Y-%m', paid_at) AS month, SUM(amount) AS total FROM payments
         WHERE reversed_at IS NULL AND paid_at >= {from} AND paid_at <= {to} GROUP BY month"
    ))
    .await?;
    let expenses = month_totals(db::query!(
        "SELECT strftime('%Y-%m', spent_at) AS month, SUM(amount) AS total FROM expenses
         WHERE spent_at >= {from} AND spent_at <= {to} GROUP BY month"
    ))
    .await?;

    Ok((0..count)
        .map(|index| {
            let month = from.plus(index.months());
            let key = month.strftime("%Y-%m").to_string();

            MonthFigures {
                month,
                invoiced: invoiced.get(&key).copied().unwrap_or(0),
                collected: collected.get(&key).copied().unwrap_or(0),
                expenses: expenses.get(&key).copied().unwrap_or(0),
            }
        })
        .collect())
}

/// Final and paid invoices per calendar year for the `count` years ending with `last`'s year, oldest first; years
/// without invoices are zero. Keys are `YYYY`.
pub async fn yearly_invoiced(last: Date, count: i32) -> laravel::Result<Vec<(String, i64)>> {
    let totals = month_totals(db::query!(
        "SELECT strftime('%Y', issue_date) AS month, SUM(total_amount) AS total FROM invoices
         WHERE status IN ('final', 'paid') GROUP BY month"
    ))
    .await?;

    Ok((0..count)
        .rev()
        .map(|back| {
            let key = last.minus(back.years()).strftime("%Y").to_string();
            let total = totals.get(&key).copied().unwrap_or(0);

            (key, total)
        })
        .collect())
}

#[derive(db::FromRow)]
struct MonthTotal {
    month: String,
    total: i64,
}

async fn month_totals(query: db::AnyQuery<'_>) -> laravel::Result<HashMap<String, i64>> {
    Ok(query
        .select_as::<MonthTotal>()
        .await?
        .into_iter()
        .map(|row| (row.month, row.total))
        .collect())
}
