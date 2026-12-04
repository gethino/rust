use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use serde::{Deserialize, Serialize};

use crate::models::{Customer, Permission, StatusFilter, TenantUser};
use crate::pdf::PdfTemplate;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ExportFormat {
    /// One PDF per invoice, named by its number.
    #[default]
    Zip,
    /// Every invoice in one PDF.
    Pdf,
}

impl ExportFormat {
    pub fn extension(self) -> &'static str {
        match self {
            Self::Zip => "zip",
            Self::Pdf => "pdf",
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum ExportStatus {
    #[default]
    Pending,
    Ready,
    Failed,
}

/// A bulk export of a customer's invoices, built by a queued job. Lives in the tenant database;
/// `user_id` is the central user who asked for it, and only they may download it until `expires_at`.
#[model]
pub struct Export {
    pub id: u64,
    pub user_id: u64,
    pub customer_id: u64,
    pub format: ExportFormat,
    pub template: PdfTemplate,
    #[default]
    pub status: ExportStatus,
    pub status_filter: StatusFilter,
    #[default]
    pub invoice_count: i32,
    pub path: Option<String>,
    pub error: Option<String>,
    pub expires_at: Timestamp,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub customer: BelongsTo<Customer>,
}

impl Export {
    pub fn is_expired(&self) -> bool {
        self.expires_at <= laravel::now().timestamp()
    }

    pub fn is_downloadable(&self) -> bool {
        self.status == ExportStatus::Ready && !self.is_expired()
    }
}

pub struct ExportPolicy;

#[policy]
impl ExportPolicy {
    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::InvoicesBulkExport)
    }

    /// Someone else's export stays invisible, not forbidden.
    pub fn download(member: &TenantUser, export: &Export) -> Access {
        if member.user_id != export.user_id {
            return Access::deny_as_not_found();
        }

        Access::allow()
    }
}
