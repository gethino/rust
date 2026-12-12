use laravel::auth::{Access, policy};
use laravel::model::{BelongsTo, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{Invoice, InvoiceStatus, Permission, TenantUser};

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum PaymentMethod {
    #[default]
    Cash,
    BankTransfer,
    Cheque,
    Card,
}

impl PaymentMethod {
    /// Most used first: every list of methods follows this order.
    pub const ALL: [Self; 4] = [Self::Cash, Self::Card, Self::Cheque, Self::BankTransfer];
}

/// Lives in the tenant database. A reversed payment stays in the history but no longer counts.
#[model]
pub struct Payment {
    pub id: u64,
    pub invoice_id: u64,
    pub amount: i64,
    pub paid_at: Date,
    pub method: PaymentMethod,
    pub reference: Option<String>,
    pub created_by_user_id: u64,
    pub reversed_at: Option<Timestamp>,
    pub reversed_by_user_id: Option<u64>,
    /// The cashier's register a point-of-sale payment was taken into; none for any other payment.
    pub register_id: Option<u64>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,

    #[belongs_to]
    pub invoice: BelongsTo<Invoice>,
}

pub struct PaymentPolicy;

#[policy]
impl PaymentPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::PaymentsView)
    }

    pub fn record(member: &TenantUser, invoice: &Invoice) -> Access {
        if !member.can_do(Permission::PaymentsRecord) {
            return Access::from(false);
        }

        if invoice.status != InvoiceStatus::Final {
            return Access::deny("not_final");
        }

        Access::allow()
    }

    pub fn reverse(member: &TenantUser, payment: &Payment) -> Access {
        if !member.can_do(Permission::PaymentsReverse) {
            return Access::from(false);
        }

        if payment.reversed_at.is_some() {
            return Access::deny("already_reversed");
        }

        Access::allow()
    }
}
