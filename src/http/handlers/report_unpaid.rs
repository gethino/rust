use laravel::inertia::{self, Page};
use laravel::prelude::*;
use laravel::time::civil::Date;
use serde::Serialize;

use crate::http::handlers::reports::{ReportKind, ReportPolicy};
use crate::models::{Invoice, InvoiceStatus, Locale, TenantUser};
use crate::pdf::{Column, ReportDocument, ReportLabels, Table, date, money};
use crate::support::dates;

/// How long an unpaid invoice has been past its due date.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Age {
    NotDue,
    Days1To30,
    Days31To60,
    Over60,
}

impl Age {
    const ALL: [Self; 4] = [Self::NotDue, Self::Days1To30, Self::Days31To60, Self::Over60];

    fn of(days_overdue: i64) -> Self {
        match days_overdue {
            ..=0 => Self::NotDue,
            1..=30 => Self::Days1To30,
            31..=60 => Self::Days31To60,
            _ => Self::Over60,
        }
    }

    fn label(self, labels: &ReportLabels) -> &'static str {
        match self {
            Self::NotDue => labels.not_due,
            Self::Days1To30 => labels.overdue_1_30,
            Self::Days31To60 => labels.overdue_31_60,
            Self::Over60 => labels.overdue_60_plus,
        }
    }
}

#[derive(Serialize)]
pub struct UnpaidReport {
    as_of: Date,
    rows: Vec<UnpaidRow>,
    ages: Vec<AgeTotal>,
    balance: i64,
}

#[derive(Serialize)]
struct UnpaidRow {
    invoice_id: u64,
    number: String,
    customer_id: u64,
    customer: String,
    issue_date: Date,
    /// A missing due date means due on the issue date.
    due_date: Date,
    total: i64,
    paid: i64,
    balance: i64,
    days_overdue: i64,
    age: Age,
}

#[derive(Serialize)]
struct AgeTotal {
    age: Age,
    count: u64,
    balance: i64,
}

pub async fn show() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view, &ReportKind::Unpaid).await?;

    Ok(inertia::render("reports/Unpaid", build().await?))
}

/// Final invoices with something still owed, oldest due date first. Always as of today: what is owed now is not a period.
pub async fn build() -> laravel::Result<UnpaidReport> {
    let today = dates::today();
    let invoices = Invoice::query()
        .filter(Invoice::status.eq(InvoiceStatus::Final))
        .get()
        .await?;

    let mut rows: Vec<UnpaidRow> = invoices
        .into_iter()
        .filter(|invoice| invoice.balance() > 0)
        .map(|invoice| {
            let due_date = invoice.due_date.unwrap_or(invoice.issue_date);
            let days_overdue = due_date.diff_in_days(&today);
            UnpaidRow {
                invoice_id: invoice.id,
                number: invoice.number().to_owned(),
                customer_id: invoice.customer_id,
                customer: invoice.customer_snapshot.name.clone(),
                issue_date: invoice.issue_date,
                due_date,
                total: invoice.total_amount,
                paid: invoice.amount_paid,
                balance: invoice.balance(),
                days_overdue,
                age: Age::of(days_overdue),
            }
        })
        .collect();
    rows.sort_by_key(|row| (row.due_date, row.invoice_id));

    let ages = Age::ALL
        .into_iter()
        .map(|age| {
            let of_age = rows.iter().filter(|row| row.age == age);
            AgeTotal {
                age,
                count: of_age.clone().count() as u64,
                balance: of_age.map(|row| row.balance).sum(),
            }
        })
        .collect::<Vec<_>>();
    let balance = rows.iter().map(|row| row.balance).sum();

    Ok(UnpaidReport {
        as_of: today,
        rows,
        ages,
        balance,
    })
}

impl UnpaidReport {
    pub fn document(&self, locale: Locale) -> ReportDocument {
        let labels = ReportLabels::of(locale);
        let mut document = ReportDocument::about(labels, labels.unpaid, labels.as_of, date(self.as_of));

        document.cards = self
            .ages
            .iter()
            .map(|total| [total.age.label(labels).to_owned(), money(total.balance)])
            .collect();
        document.tables.push(Table {
            title: None,
            columns: vec![
                Column::code(labels.invoice),
                Column::text(labels.customer),
                Column::code(labels.due),
                Column::number(labels.days_overdue),
                Column::number(labels.balance),
            ],
            rows: self
                .rows
                .iter()
                .map(|row| {
                    vec![
                        row.number.clone(),
                        row.customer.clone(),
                        date(row.due_date),
                        row.days_overdue.max(0).to_string(),
                        money(row.balance),
                    ]
                })
                .collect(),
            totals: Some(vec![
                labels.total.to_owned(),
                String::new(),
                String::new(),
                String::new(),
                money(self.balance),
            ]),
        });

        document
    }
}
