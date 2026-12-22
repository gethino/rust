use laravel::auth::{Access, policy};
use laravel::db::{self, Condition};
use laravel::model::{BelongsTo, Faker, HasMany, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{Customer, Locale, Payment, Permission, TenantUser};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum InvoiceStatus {
    #[default]
    Proforma,
    Final,
    Paid,
    Cancelled,
}

impl InvoiceStatus {
    /// A final invoice is paid once its payments cover the total, and final again when they don't.
    pub fn settled(self, total: i64, amount_paid: i64) -> Self {
        match self {
            Self::Final | Self::Paid if amount_paid >= total => Self::Paid,
            Self::Final | Self::Paid => Self::Final,
            status => status,
        }
    }
}

/// Which invoices a list or an export covers.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum StatusFilter {
    #[default]
    All,
    Proforma,
    Final,
    Paid,
    Cancelled,
}

impl StatusFilter {
    pub fn condition(self) -> Option<Condition> {
        let status = match self {
            Self::All => return None,
            Self::Proforma => InvoiceStatus::Proforma,
            Self::Final => InvoiceStatus::Final,
            Self::Paid => InvoiceStatus::Paid,
            Self::Cancelled => InvoiceStatus::Cancelled,
        };

        Some(Invoice::status.eq(status))
    }
}

/// The customer as they were billed, so later edits to the customer don't rewrite old invoices.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct CustomerSnapshot {
    pub name: String,
    pub company_name: Option<String>,
    pub phone: String,
    pub address: Option<String>,
}

impl From<&Customer> for CustomerSnapshot {
    fn from(customer: &Customer) -> Self {
        Self {
            name: customer.name.clone(),
            company_name: customer.company_name.clone(),
            phone: customer.phone.clone(),
            address: customer.address.clone(),
        }
    }
}

/// Lives in the tenant database. Amounts are dirhams; `total_amount` is after the discount.
#[model]
pub struct Invoice {
    pub id: u64,
    pub proforma_seq: i64,
    pub proforma_number: String,
    pub invoice_seq: Option<i64>,
    pub invoice_number: Option<String>,
    pub customer_id: u64,
    pub customer_snapshot: CustomerSnapshot,
    #[default]
    pub status: InvoiceStatus,
    pub issue_date: Date,
    pub due_date: Option<Date>,
    #[default]
    pub discount_amount: i64,
    #[default]
    pub total_amount: i64,
    #[default]
    pub amount_paid: i64,
    pub notes: Option<String>,
    pub created_by_user_id: u64,
    pub finalized_at: Option<Timestamp>,
    pub cancelled_at: Option<Timestamp>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
    /// The project this invoice is part of. Last, as the column was added after the others.
    pub project_id: Option<u64>,

    #[belongs_to]
    pub customer: BelongsTo<Customer>,
    #[has_many]
    pub items: HasMany<InvoiceItem>,
    #[has_many]
    pub payments: HasMany<Payment>,
}

impl Invoice {
    /// The number a reader knows the invoice by: its invoice number once final.
    pub fn number(&self) -> &str {
        self.invoice_number.as_deref().unwrap_or(&self.proforma_number)
    }

    pub fn subtotal(&self) -> i64 {
        self.total_amount + self.discount_amount
    }

    pub fn balance(&self) -> i64 {
        self.total_amount - self.amount_paid
    }

    pub fn is_editable(&self) -> bool {
        matches!(self.status, InvoiceStatus::Proforma | InvoiceStatus::Final)
    }
}

/// A bare proforma with no items, for tests that need many invoices quickly. Real invoices go through
/// `actions::invoices`, which numbers them and totals their items.
#[factory(Invoice)]
pub struct InvoiceFactory;

impl InvoiceFactory {
    fn definition(fake: &mut Faker) -> impl IntoCreate<Invoice> {
        let seq = fake.unique().number(1..1_000_000_000_i64);

        create!(Invoice {
            proforma_seq: seq,
            proforma_number: format!("PRO-{seq:04}"),
            customer: Customer::factory(),
            customer_snapshot: (CustomerSnapshot {
                name: fake.name(),
                company_name: None,
                phone: "+218910000000".to_owned(),
                address: None,
            }),
            issue_date: crate::support::dates::today(),
            created_by_user_id: 1_u64,
        })
    }
}

#[model]
pub struct InvoiceItem {
    pub id: u64,
    pub invoice_id: u64,
    pub product_id: Option<u64>,
    pub description: String,
    pub unit_id: u64,
    /// The unit's names when the line was written, so renaming a unit never rewrites an issued invoice.
    pub unit_ar: String,
    pub unit_en: String,
    /// Thousandths of the unit: 1.5 kg is 1500.
    pub quantity: i64,
    pub unit_price: i64,
    pub line_total: i64,
    pub position: i32,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

impl InvoiceItem {
    pub fn unit(&self, locale: Locale) -> &str {
        match locale {
            Locale::Ar => &self.unit_ar,
            Locale::En => &self.unit_en,
        }
    }
}

pub struct InvoicePolicy;

#[policy]
impl InvoicePolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::InvoicesView)
    }

    pub fn view(member: &TenantUser, _invoice: &Invoice) -> bool {
        member.can_do(Permission::InvoicesView)
    }

    pub fn create(member: &TenantUser) -> bool {
        member.can_do(Permission::InvoicesCreateEdit)
    }

    /// A counter sale creates, finalizes and settles an invoice in one go, so the member needs all three powers.
    pub fn sell(member: &TenantUser) -> bool {
        member.can_do(Permission::PosSell)
            && member.can_do(Permission::InvoicesCreateEdit)
            && member.can_do(Permission::InvoicesFinalize)
            && member.can_do(Permission::PaymentsRecord)
    }

    pub fn board(member: &TenantUser) -> bool {
        member.can_do(Permission::InvoicesView) && member.can_do(Permission::InvoicesBoard)
    }

    pub fn update(member: &TenantUser, invoice: &Invoice) -> Access {
        if !member.can_do(Permission::InvoicesCreateEdit) {
            return Access::from(false);
        }

        if !invoice.is_editable() {
            return Access::deny("locked");
        }

        Access::allow()
    }

    /// A project only groups invoices, so it can change even once the invoice is paid or cancelled.
    pub fn assign_project(member: &TenantUser, _invoice: &Invoice) -> bool {
        member.can_do(Permission::InvoicesCreateEdit) && member.can_do(Permission::ProjectsView)
    }

    pub fn finalize(member: &TenantUser, invoice: &Invoice) -> Access {
        if !member.can_do(Permission::InvoicesFinalize) {
            return Access::from(false);
        }

        if invoice.status != InvoiceStatus::Proforma {
            return Access::deny("not_proforma");
        }

        Access::allow()
    }

    pub fn cancel(member: &TenantUser, invoice: &Invoice) -> Access {
        if !member.can_do(Permission::InvoicesVoid) {
            return Access::from(false);
        }

        if invoice.amount_paid > 0 {
            return Access::deny("has_payments");
        }

        if !invoice.is_editable() {
            return Access::deny("locked");
        }

        Access::allow()
    }
}
