use laravel::auth::{Access, policy};
use laravel::db;
use laravel::model::{Faker, IntoCreate, create, factory, model};
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use serde::{Deserialize, Serialize};

use crate::models::{PaymentMethod, Permission, TenantUser};

/// How the cash in the drawer is entered at close: one counted total, or a count of each note and coin.
#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum CountMode {
    #[default]
    Total,
    Denominations,
}

/// Notes and coins in dirhams: 1 dinar is 1000 dirhams.
pub const DENOMINATIONS: [i64; 7] = [50_000, 20_000, 10_000, 5_000, 1_000, 500, 250];

/// What one payment method took during a register's life, net of payments reversed since.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
pub struct MethodTotal {
    pub method: PaymentMethod,
    pub count: u64,
    pub amount: i64,
}

/// Frozen when the register closes, so later reversals never rewrite a closed day.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct Totals {
    pub methods: Vec<MethodTotal>,
    pub reversed_count: u64,
    pub reversed_cash: i64,
}

/// One cashier's session at the till. Lives in the tenant database; amounts are in dirhams.
#[model]
pub struct Register {
    pub id: u64,
    pub cashier_user_id: u64,
    pub opened_at: Timestamp,
    /// The business day in Tripoli it was opened on, for finding it in lists.
    pub opened_on: Date,
    #[default]
    pub opening_float: i64,
    pub closed_at: Option<Timestamp>,
    pub closed_by_user_id: Option<u64>,
    pub expected_cash: Option<i64>,
    pub counted_cash: Option<i64>,
    pub totals: Option<Totals>,
    pub count_breakdown: Option<CountBreakdown>,
    pub note: Option<String>,
    pub created_at: Timestamp,
    pub updated_at: Timestamp,
}

/// How many of each denomination were counted, as `(denomination, count)` pairs.
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize, db::Json)]
pub struct CountBreakdown(pub Vec<(i64, u64)>);

impl Register {
    pub fn is_open(&self) -> bool {
        self.closed_at.is_none()
    }

    pub fn difference(&self) -> Option<i64> {
        Some(self.counted_cash? - self.expected_cash?)
    }

    /// The register the cashier is currently selling into.
    pub async fn open_for(user_id: u64) -> laravel::Result<Option<Self>> {
        Self::query()
            .filter(Self::cashier_user_id.eq(user_id) & Self::closed_at.is_null())
            .first()
            .await
    }
}

pub struct RegisterPolicy;

#[policy]
impl RegisterPolicy {
    pub fn view_any(member: &TenantUser) -> bool {
        member.can_do(Permission::PosSell) || member.can_do(Permission::RegistersManage)
    }

    pub fn view(member: &TenantUser, register: &Register) -> bool {
        member.can_do(Permission::RegistersManage)
            || (member.can_do(Permission::PosSell) && register.cashier_user_id == member.user_id)
    }

    pub fn open(member: &TenantUser) -> bool {
        member.can_do(Permission::PosSell)
    }

    pub fn close(member: &TenantUser, register: &Register) -> Access {
        if !Self::view(member, register) {
            return Access::from(false);
        }

        if !register.is_open() {
            return Access::deny("already_closed");
        }

        Access::allow()
    }
}

#[factory(Register)]
pub struct RegisterFactory;

impl RegisterFactory {
    fn definition(_: &mut Faker) -> impl IntoCreate<Register> {
        create!(Register {
            cashier_user_id: 1_u64,
            opened_at: laravel::now(),
            opened_on: crate::support::dates::today(),
        })
    }
}
