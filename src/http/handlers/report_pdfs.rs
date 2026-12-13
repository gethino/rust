use laravel::prelude::*;

use crate::http::handlers::reports::{ReportKind, ReportPolicy};
use crate::http::handlers::{report_customers, report_ledger, report_profit_loss, report_summary, report_unpaid};
use crate::models::TenantUser;
use crate::pdf::{self, Letterhead};
use crate::support::period::{Period, PeriodQuery};

/// The report's printable copy, built from the same data as its page.
pub async fn show(Params(report): Params<ReportKind>, Query(query): Query<PeriodQuery>) -> laravel::Result<Response> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view, &report).await?;

    let locale = member.tenant.locale;
    let period = Period::resolve(&query, locale);
    let document = match report {
        ReportKind::Summary => report_summary::build(&member, &period).await?.document(locale),
        ReportKind::Customers => report_customers::build(&member, &period).await?.document(locale),
        ReportKind::Unpaid => report_unpaid::build().await?.document(locale),
        ReportKind::Ledger => report_ledger::build(&member, &period).await?.document(locale),
        ReportKind::ProfitLoss => report_profit_loss::build(&member, &period).await?.document(locale),
    };
    let pdf = pdf::render_report(&Letterhead::of(&member.tenant).await?, &document).await?;

    Ok(pdf.with_headers([
        ("content-type", "application/pdf".to_owned()),
        (
            "content-disposition",
            match report {
                ReportKind::Unpaid => format!("inline; filename=\"unpaid-{}.pdf\"", crate::support::dates::today()),
                _ => format!(
                    "inline; filename=\"{}-{}_{}.pdf\"",
                    report.slug(),
                    period.from,
                    period.to
                ),
            },
        ),
    ]))
}
