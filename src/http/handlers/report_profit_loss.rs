use laravel::db;
use laravel::inertia::{self, Page};
use laravel::prelude::*;
use serde::Serialize;

use crate::actions::reports;
use crate::http::handlers::reports::{ReportKind, ReportPolicy};
use crate::models::{Locale, TenantUser};
use crate::pdf::{Column, ReportDocument, ReportLabels, Table, money};
use crate::support::period::{Period, PeriodQuery, month_name};

/// Cash profit is collected − expenses; accrual profit is invoiced − expenses.
#[derive(Serialize)]
pub struct ProfitLossReport {
    period: Period,
    invoiced: i64,
    collected: i64,
    expenses: i64,
    cash_profit: i64,
    accrual_profit: i64,
    categories: Vec<CategoryTotal>,
    months: Option<Vec<ProfitLossMonth>>,
}

#[derive(Serialize, db::FromRow)]
struct CategoryTotal {
    category: Option<String>,
    total: i64,
}

#[derive(Serialize)]
struct ProfitLossMonth {
    month: String,
    invoiced: i64,
    collected: i64,
    expenses: i64,
    cash_profit: i64,
    accrual_profit: i64,
}

pub async fn show(Query(query): Query<PeriodQuery>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view, &ReportKind::ProfitLoss).await?;

    let period = Period::resolve(&query, member.tenant.locale);

    Ok(inertia::render("reports/ProfitLoss", build(&member, &period).await?))
}

pub async fn build(_member: &TenantUser, period: &Period) -> laravel::Result<ProfitLossReport> {
    let (from, to) = (period.from, period.to);
    let invoiced = reports::invoiced(from, to).await?;
    let collected = reports::collected(from, to).await?;
    let expenses = reports::spent(from, to).await?;

    let categories = db::query!(
        "SELECT category, SUM(amount) AS total FROM expenses WHERE spent_at >= {from} AND spent_at <= {to}
         GROUP BY category ORDER BY category IS NULL, total DESC, category"
    )
    .select_as::<CategoryTotal>()
    .await?;

    let months = if period.is_year() {
        let months = reports::monthly(from, 12).await?;
        Some(
            months
                .into_iter()
                .map(|month| ProfitLossMonth {
                    month: month.key(),
                    invoiced: month.invoiced,
                    collected: month.collected,
                    expenses: month.expenses,
                    cash_profit: month.collected - month.expenses,
                    accrual_profit: month.invoiced - month.expenses,
                })
                .collect(),
        )
    } else {
        None
    };

    Ok(ProfitLossReport {
        period: period.clone(),
        invoiced,
        collected,
        expenses,
        cash_profit: collected - expenses,
        accrual_profit: invoiced - expenses,
        categories,
        months,
    })
}

impl ProfitLossReport {
    pub fn document(&self, locale: Locale) -> ReportDocument {
        let labels = ReportLabels::of(locale);
        let mut document = ReportDocument::new(labels, labels.profit_loss, &self.period);

        document.cards = vec![
            [labels.cash_profit.to_owned(), money(self.cash_profit)],
            [labels.accrual_profit.to_owned(), money(self.accrual_profit)],
            [labels.expenses.to_owned(), money(self.expenses)],
        ];
        document.tables.push(Table {
            title: None,
            columns: vec![
                Column::text(""),
                Column::number(labels.cash_basis),
                Column::number(labels.accrual_basis),
            ],
            rows: vec![
                vec![labels.income.to_owned(), money(self.collected), money(self.invoiced)],
                vec![labels.expenses.to_owned(), money(-self.expenses), money(-self.expenses)],
            ],
            totals: Some(vec![
                labels.profit.to_owned(),
                money(self.cash_profit),
                money(self.accrual_profit),
            ]),
        });
        if !self.categories.is_empty() {
            document.tables.push(Table {
                title: Some(labels.by_category),
                columns: vec![Column::text(labels.category), Column::number(labels.expenses)],
                rows: self
                    .categories
                    .iter()
                    .map(|category| {
                        vec![
                            category
                                .category
                                .clone()
                                .unwrap_or_else(|| labels.uncategorized.to_owned()),
                            money(category.total),
                        ]
                    })
                    .collect(),
                totals: Some(vec![labels.total.to_owned(), money(self.expenses)]),
            });
        }
        if let Some(months) = &self.months {
            document.tables.push(Table {
                title: Some(labels.by_month),
                columns: vec![
                    Column::text(labels.month),
                    Column::number(labels.invoiced),
                    Column::number(labels.collected),
                    Column::number(labels.expenses),
                    Column::number(labels.cash_profit),
                    Column::number(labels.accrual_profit),
                ],
                rows: months
                    .iter()
                    .enumerate()
                    .map(|(index, month)| {
                        vec![
                            month_name(i8::try_from(index + 1).unwrap_or(1), locale).to_owned(),
                            money(month.invoiced),
                            money(month.collected),
                            money(month.expenses),
                            money(month.cash_profit),
                            money(month.accrual_profit),
                        ]
                    })
                    .collect(),
                totals: Some(vec![
                    labels.total.to_owned(),
                    money(self.invoiced),
                    money(self.collected),
                    money(self.expenses),
                    money(self.cash_profit),
                    money(self.accrual_profit),
                ]),
            });
        }

        document
    }
}
