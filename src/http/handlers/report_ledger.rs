use std::iter::Peekable;

use laravel::inertia::{self, Page};
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::Serialize;

use crate::actions::reports;
use crate::http::handlers::reports::{ReportKind, ReportPolicy};
use crate::models::{Expense, Locale, Payment, PaymentMethod, TenantUser};
use crate::pdf::{self, Column, ReportDocument, ReportLabels, Table, money};
use crate::support::period::{Period, PeriodQuery};

/// The most entries a ledger lists; a custom period spans at most a year.
pub const MAX_ENTRIES: usize = 2000;

#[derive(Serialize)]
pub struct LedgerReport {
    period: Period,
    entries: Vec<LedgerEntry>,
    totals: Totals,
    truncated: bool,
}

/// Money in (a payment) or out (an expense), with the running balance after it.
#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
enum LedgerEntry {
    In {
        date: Date,
        amount: i64,
        balance: i64,
        payment_id: u64,
        invoice_id: u64,
        invoice_number: String,
        customer_name: String,
        method: PaymentMethod,
    },
    Out {
        date: Date,
        amount: i64,
        balance: i64,
        expense_id: u64,
        title: String,
        category: Option<String>,
    },
}

#[derive(Serialize)]
struct Totals {
    #[serde(rename = "in")]
    money_in: i64,
    #[serde(rename = "out")]
    money_out: i64,
    net: i64,
}

pub async fn show(Query(query): Query<PeriodQuery>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view, &ReportKind::Ledger).await?;

    let period = Period::resolve(&query, member.tenant.locale);

    Ok(inertia::render("reports/Ledger", build(&member, &period).await?))
}

/// Payments and expenses in date order, payments first on a day, each list in the order it was recorded.
pub async fn build(_member: &TenantUser, period: &Period) -> laravel::Result<LedgerReport> {
    let (from, to) = (period.from, period.to);

    let payments = Payment::query()
        .with(Payment::invoice)
        .filter(Payment::reversed_at.is_null())
        .filter(Payment::paid_at.ge(from) & Payment::paid_at.le(to));
    let expenses = Expense::query().filter(Expense::spent_at.ge(from) & Expense::spent_at.le(to));
    let count = payments.count().await? + expenses.count().await?;

    let payments = payments
        .order_by(Payment::paid_at)
        .order_by(Payment::id)
        .limit(MAX_ENTRIES as u64)
        .get()
        .await?;
    let expenses = expenses
        .order_by(Expense::spent_at)
        .order_by(Expense::id)
        .limit(MAX_ENTRIES as u64)
        .get()
        .await?;
    let entries = merge(payments.into_iter().peekable(), expenses.into_iter().peekable());

    let money_in = reports::collected(from, to).await?;
    let money_out = reports::spent(from, to).await?;

    Ok(LedgerReport {
        period: period.clone(),
        entries,
        totals: Totals {
            money_in,
            money_out,
            net: money_in - money_out,
        },
        truncated: count > MAX_ENTRIES as u64,
    })
}

fn merge(
    mut payments: Peekable<impl Iterator<Item = Payment>>,
    mut expenses: Peekable<impl Iterator<Item = Expense>>,
) -> Vec<LedgerEntry> {
    let mut entries = Vec::new();
    let mut balance = 0;

    while entries.len() < MAX_ENTRIES {
        let payment_first = match (payments.peek(), expenses.peek()) {
            (Some(payment), Some(expense)) => payment.paid_at <= expense.spent_at,
            (Some(_), None) => true,
            (None, Some(_)) => false,
            (None, None) => break,
        };

        let entry = if payment_first {
            let Some(payment) = payments.next() else { break };
            balance += payment.amount;
            LedgerEntry::In {
                date: payment.paid_at,
                amount: payment.amount,
                balance,
                payment_id: payment.id,
                invoice_id: payment.invoice_id,
                invoice_number: payment.invoice.number().to_owned(),
                customer_name: payment.invoice.customer_snapshot.name.clone(),
                method: payment.method,
            }
        } else {
            let Some(expense) = expenses.next() else { break };
            balance -= expense.amount;
            LedgerEntry::Out {
                date: expense.spent_at,
                amount: expense.amount,
                balance,
                expense_id: expense.id,
                title: expense.title,
                category: expense.category,
            }
        };
        entries.push(entry);
    }

    entries
}

impl LedgerReport {
    pub fn document(&self, locale: Locale) -> ReportDocument {
        let labels = ReportLabels::of(locale);
        let mut document = ReportDocument::new(labels, labels.ledger, &self.period);

        document.cards = vec![
            [labels.money_in.to_owned(), money(self.totals.money_in)],
            [labels.money_out.to_owned(), money(self.totals.money_out)],
            [labels.net.to_owned(), money(self.totals.net)],
        ];
        document.tables.push(Table {
            title: None,
            columns: vec![
                Column::code(labels.date),
                Column::code(labels.reference),
                Column::text(labels.details),
                Column::number(labels.money_in),
                Column::number(labels.money_out),
                Column::number(labels.balance_after),
            ],
            rows: self.entries.iter().map(|entry| entry.row(labels)).collect(),
            totals: Some(vec![
                labels.total.to_owned(),
                String::new(),
                String::new(),
                money(self.totals.money_in),
                money(self.totals.money_out),
                money(self.totals.net),
            ]),
        });
        document.note = self.truncated.then_some(labels.truncated);

        document
    }
}

impl LedgerEntry {
    fn row(&self, labels: &ReportLabels) -> Vec<String> {
        match self {
            Self::In {
                date,
                amount,
                balance,
                invoice_number,
                customer_name,
                method,
                ..
            } => vec![
                pdf::date(*date),
                invoice_number.clone(),
                pdf::joined(&[customer_name, labels.method(*method)]),
                money(*amount),
                String::new(),
                money(*balance),
            ],
            Self::Out {
                date,
                amount,
                balance,
                title,
                category,
                ..
            } => vec![
                pdf::date(*date),
                String::new(),
                match category {
                    Some(category) => pdf::joined(&[title, category]),
                    None => title.clone(),
                },
                String::new(),
                money(*amount),
                money(*balance),
            ],
        }
    }
}
