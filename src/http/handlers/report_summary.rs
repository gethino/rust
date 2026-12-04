use laravel::inertia::{self, Page};
use laravel::prelude::*;
use serde::Serialize;

use crate::actions::reports;
use crate::http::handlers::reports::{ReportKind, ReportPolicy};
use crate::models::{Locale, Permission, TenantUser};
use crate::pdf::{Column, ReportDocument, ReportLabels, Table, money};
use crate::support::period::{Period, PeriodQuery, month_name};

#[derive(Serialize)]
pub struct SummaryReport {
    period: Period,
    invoiced: i64,
    collected: i64,
    invoice_count: u64,
    /// Only for members who may see profit and loss.
    expenses: Option<i64>,
    months: Option<Vec<SummaryMonth>>,
}

#[derive(Serialize)]
struct SummaryMonth {
    month: String,
    invoiced: i64,
    collected: i64,
    expenses: Option<i64>,
}

pub async fn show(Query(query): Query<PeriodQuery>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view, &ReportKind::Summary).await?;

    let period = Period::resolve(&query, member.tenant.locale);

    Ok(inertia::render("reports/Summary", build(&member, &period).await?))
}

pub async fn build(member: &TenantUser, period: &Period) -> laravel::Result<SummaryReport> {
    let with_expenses = member.can_do(Permission::ReportsViewProfitLoss);
    let (from, to) = (period.from, period.to);

    let months = if period.is_year() {
        let months = reports::monthly(from, 12).await?;
        Some(
            months
                .into_iter()
                .map(|month| SummaryMonth {
                    month: month.key(),
                    invoiced: month.invoiced,
                    collected: month.collected,
                    expenses: with_expenses.then_some(month.expenses),
                })
                .collect(),
        )
    } else {
        None
    };

    Ok(SummaryReport {
        period: period.clone(),
        invoiced: reports::invoiced(from, to).await?,
        collected: reports::collected(from, to).await?,
        invoice_count: reports::invoice_count(from, to).await?,
        expenses: if with_expenses {
            Some(reports::spent(from, to).await?)
        } else {
            None
        },
        months,
    })
}

impl SummaryReport {
    pub fn document(&self, locale: Locale) -> ReportDocument {
        let labels = ReportLabels::of(locale);
        let mut document = ReportDocument::new(labels, labels.summary, &self.period);

        document.cards = vec![
            [labels.invoiced.to_owned(), money(self.invoiced)],
            [labels.collected.to_owned(), money(self.collected)],
            [labels.invoice_count.to_owned(), self.invoice_count.to_string()],
        ];
        if let Some(expenses) = self.expenses {
            document.cards.push([labels.expenses.to_owned(), money(expenses)]);
        }

        if let Some(months) = &self.months {
            let mut columns = vec![
                Column::text(labels.month),
                Column::number(labels.invoiced),
                Column::number(labels.collected),
            ];
            let mut totals = vec![labels.total.to_owned(), money(self.invoiced), money(self.collected)];
            if let Some(expenses) = self.expenses {
                columns.push(Column::number(labels.expenses));
                totals.push(money(expenses));
            }

            document.tables.push(Table {
                title: Some(labels.by_month),
                columns,
                rows: months
                    .iter()
                    .enumerate()
                    .map(|(index, month)| {
                        let mut row = vec![
                            month_name(i8::try_from(index + 1).unwrap_or(1), locale).to_owned(),
                            money(month.invoiced),
                            money(month.collected),
                        ];
                        row.extend(month.expenses.map(money));
                        row
                    })
                    .collect(),
                totals: Some(totals),
            });
        }

        document
    }
}
