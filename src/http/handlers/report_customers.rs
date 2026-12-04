use std::collections::BTreeMap;

use laravel::db;
use laravel::inertia::{self, Page};
use laravel::prelude::*;
use serde::Serialize;

use crate::http::handlers::reports::{ReportKind, ReportPolicy};
use crate::models::{Customer, Locale, TenantUser};
use crate::pdf::{self, Column, ReportDocument, ReportLabels, Table, money};
use crate::support::period::{Period, PeriodQuery};

#[derive(Serialize)]
pub struct CustomersReport {
    period: Period,
    rows: Vec<CustomerSalesRow>,
    totals: Totals,
}

#[derive(Serialize)]
struct CustomerSalesRow {
    customer_id: u64,
    name: String,
    company_name: Option<String>,
    invoice_count: u64,
    invoiced: i64,
    collected: i64,
    /// Everything still owed on the customer's final invoices, whenever they were issued.
    balance: i64,
}

#[derive(Default, Serialize)]
struct Totals {
    invoice_count: u64,
    invoiced: i64,
    collected: i64,
    balance: i64,
}

#[derive(db::FromRow)]
struct Billed {
    customer_id: u64,
    invoice_count: u64,
    invoiced: i64,
}

#[derive(db::FromRow)]
struct CustomerTotal {
    customer_id: u64,
    total: i64,
}

pub async fn show(Query(query): Query<PeriodQuery>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view, &ReportKind::Customers).await?;

    let period = Period::resolve(&query, member.tenant.locale);

    Ok(inertia::render("reports/Customers", build(&member, &period).await?))
}

/// Customers with something invoiced or collected in the period, biggest first.
pub async fn build(_member: &TenantUser, period: &Period) -> laravel::Result<CustomersReport> {
    let (from, to) = (period.from, period.to);

    let billed = db::query!(
        "SELECT customer_id, COUNT(*) AS invoice_count, SUM(total_amount) AS invoiced FROM invoices
         WHERE status IN ('final', 'paid') AND issue_date >= {from} AND issue_date <= {to} GROUP BY customer_id"
    )
    .select_as::<Billed>()
    .await?;
    let collected = db::query!(
        "SELECT invoices.customer_id AS customer_id, SUM(payments.amount) AS total FROM payments
         JOIN invoices ON invoices.id = payments.invoice_id
         WHERE payments.reversed_at IS NULL AND payments.paid_at >= {from} AND payments.paid_at <= {to}
         GROUP BY invoices.customer_id"
    )
    .select_as::<CustomerTotal>()
    .await?;

    let mut rows: BTreeMap<u64, CustomerSalesRow> = BTreeMap::new();
    for billed in billed {
        let row = rows
            .entry(billed.customer_id)
            .or_insert_with(|| CustomerSalesRow::new(billed.customer_id));
        row.invoice_count = billed.invoice_count;
        row.invoiced = billed.invoiced;
    }
    for collected in collected {
        rows.entry(collected.customer_id)
            .or_insert_with(|| CustomerSalesRow::new(collected.customer_id))
            .collected = collected.total;
    }

    let ids: Vec<u64> = rows.keys().copied().collect();
    if ids.is_empty() {
        return Ok(CustomersReport {
            period: period.clone(),
            rows: Vec::new(),
            totals: Totals::default(),
        });
    }
    let balances = db::query!(
        "SELECT customer_id, SUM(total_amount - amount_paid) AS total FROM invoices
         WHERE status = 'final' AND customer_id IN ({...ids}) GROUP BY customer_id"
    )
    .select_as::<CustomerTotal>()
    .await?;
    for balance in balances {
        if let Some(row) = rows.get_mut(&balance.customer_id) {
            row.balance = balance.total;
        }
    }
    for customer in Customer::query().filter(Customer::id.is_in(ids)).get().await? {
        if let Some(row) = rows.get_mut(&customer.id) {
            row.name = customer.name;
            row.company_name = customer.company_name;
        }
    }

    let mut rows: Vec<CustomerSalesRow> = rows.into_values().collect();
    rows.sort_by(|a, b| b.invoiced.cmp(&a.invoiced).then_with(|| a.name.cmp(&b.name)));
    let totals = rows.iter().fold(Totals::default(), |totals, row| Totals {
        invoice_count: totals.invoice_count + row.invoice_count,
        invoiced: totals.invoiced + row.invoiced,
        collected: totals.collected + row.collected,
        balance: totals.balance + row.balance,
    });

    Ok(CustomersReport {
        period: period.clone(),
        rows,
        totals,
    })
}

impl CustomerSalesRow {
    fn new(customer_id: u64) -> Self {
        Self {
            customer_id,
            name: String::new(),
            company_name: None,
            invoice_count: 0,
            invoiced: 0,
            collected: 0,
            balance: 0,
        }
    }
}

impl CustomersReport {
    pub fn document(&self, locale: Locale) -> ReportDocument {
        let labels = ReportLabels::of(locale);
        let mut document = ReportDocument::new(labels, labels.customers, &self.period);

        document.cards = vec![
            [labels.invoiced.to_owned(), money(self.totals.invoiced)],
            [labels.collected.to_owned(), money(self.totals.collected)],
            [labels.balance.to_owned(), money(self.totals.balance)],
        ];
        document.tables.push(Table {
            title: None,
            columns: vec![
                Column::text(labels.customer),
                Column::number(labels.invoices),
                Column::number(labels.invoiced),
                Column::number(labels.collected),
                Column::number(labels.balance),
            ],
            rows: self
                .rows
                .iter()
                .map(|row| {
                    let name = match &row.company_name {
                        Some(company) => pdf::joined(&[&row.name, company]),
                        None => row.name.clone(),
                    };
                    vec![
                        name,
                        row.invoice_count.to_string(),
                        money(row.invoiced),
                        money(row.collected),
                        money(row.balance),
                    ]
                })
                .collect(),
            totals: Some(vec![
                labels.total.to_owned(),
                self.totals.invoice_count.to_string(),
                money(self.totals.invoiced),
                money(self.totals.collected),
                money(self.totals.balance),
            ]),
        });

        document
    }
}
