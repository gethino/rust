use laravel::auth::policy;
use laravel::inertia::{self, Page};
use laravel::prelude::*;
use serde::Deserialize;

use crate::models::{Permission, TenantUser};

/// The reports, as named in their URLs.
#[derive(Clone, Copy, Debug, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "kebab-case")]
pub enum ReportKind {
    Summary,
    Customers,
    Unpaid,
    Ledger,
    ProfitLoss,
}

impl ReportKind {
    pub fn permission(self) -> Permission {
        match self {
            Self::Summary | Self::Customers | Self::Unpaid => Permission::ReportsViewSales,
            Self::Ledger | Self::ProfitLoss => Permission::ReportsViewProfitLoss,
        }
    }

    /// The report's name in URLs and file names.
    pub fn slug(self) -> &'static str {
        match self {
            Self::Summary => "summary",
            Self::Customers => "customers",
            Self::Unpaid => "unpaid",
            Self::Ledger => "ledger",
            Self::ProfitLoss => "profit-loss",
        }
    }
}

pub struct ReportPolicy;

#[policy]
impl ReportPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::ReportsViewSales) || member.can_do(Permission::ReportsViewProfitLoss)
    }

    pub fn view(member: &TenantUser, report: &ReportKind) -> bool {
        member.can_do(report.permission())
    }
}

/// The reports this member may open, listed from the shared permissions.
pub async fn index() -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(ReportPolicy::view_any, ()).await?;

    Ok(inertia::render("reports/Index", ()))
}
