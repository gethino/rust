use laravel::auth::Authorizable;
use laravel::db;
use laravel::model::{create, update};
use laravel::time::Timestamp;
use laravel::validation::invalid;
use serde::Serialize;

use crate::activity;
use crate::models::{
    CountBreakdown, MethodTotal, Payment, PaymentMethod, Register, RegisterPolicy, TenantUser, Totals,
};
use crate::support::{dates, money};

const ATTEMPTS: u32 = 5;

/// The cash a register should hold right now, and what each payment method took.
pub struct Summary {
    pub totals: Totals,
    pub expected_cash: i64,
}

/// One payment taken into a register, with the invoice it paid.
#[derive(Serialize)]
pub struct Sale {
    pub payment_id: u64,
    pub invoice_id: u64,
    pub invoice_number: String,
    pub method: PaymentMethod,
    pub amount: i64,
    pub paid_at: Timestamp,
    pub reversed: bool,
}

/// What the cashier counted: one total, or a count of each denomination.
pub enum Count {
    Total(i64),
    Denominations(Vec<(i64, u64)>),
}

impl Count {
    pub fn cash(&self) -> Option<i64> {
        match self {
            Self::Total(total) => Some(*total),
            Self::Denominations(counts) => counts.iter().try_fold(0_i64, |sum, (denomination, count)| {
                sum.checked_add(denomination.checked_mul(i64::try_from(*count).ok()?)?)
            }),
        }
    }
}

/// A new register starts from the cash the cashier's last one ended with.
pub async fn suggested_float(user_id: u64) -> laravel::Result<i64> {
    let last = Register::query()
        .filter(Register::cashier_user_id.eq(user_id) & Register::closed_at.is_not_null())
        .order_by(Register::closed_at.desc())
        .order_by(Register::id.desc())
        .first()
        .await?;

    Ok(last.and_then(|register| register.counted_cash).unwrap_or(0))
}

pub async fn open(member: &TenantUser, opening_float: i64) -> laravel::Result<Register> {
    member.authorize(RegisterPolicy::open, ()).await?;

    let register = db::transaction_with_attempts(ATTEMPTS, async |_| {
        if Register::open_for(member.user_id).await?.is_some() {
            invalid!(opening_float => "already_open");
        }

        create!(Register {
            cashier_user_id: member.user_id,
            opened_at: laravel::now(),
            opened_on: dates::today(),
            opening_float: opening_float,
        })
        .await
    })
    .await?;

    let label = format!("#{}", register.id);
    activity::log("register.opened", Some(("register", register.id, &label)), None).await;

    Ok(register)
}

pub async fn summary(register: &Register) -> laravel::Result<Summary> {
    let payments = Payment::query()
        .filter(Payment::register_id.eq(register.id))
        .get()
        .await?;

    let methods: Vec<MethodTotal> = PaymentMethod::ALL
        .into_iter()
        .filter_map(|method| {
            let taken: Vec<_> = payments
                .iter()
                .filter(|payment| payment.method == method && payment.reversed_at.is_none())
                .collect();
            (!taken.is_empty()).then(|| MethodTotal {
                method,
                count: taken.len() as u64,
                amount: taken.iter().map(|payment| payment.amount).sum(),
            })
        })
        .collect();
    let reversed: Vec<_> = payments
        .iter()
        .filter(|payment| payment.reversed_at.is_some())
        .collect();
    let cash = methods
        .iter()
        .find(|total| total.method == PaymentMethod::Cash)
        .map_or(0, |total| total.amount);

    Ok(Summary {
        expected_cash: register.opening_float + cash,
        totals: Totals {
            methods,
            reversed_count: reversed.len() as u64,
            reversed_cash: reversed
                .iter()
                .filter(|payment| payment.method == PaymentMethod::Cash)
                .map(|payment| payment.amount)
                .sum(),
        },
    })
}

/// Close the register and freeze what it took, whatever happens to its payments afterwards.
pub async fn close(
    member: &TenantUser,
    register: &Register,
    count: Count,
    note: Option<String>,
) -> laravel::Result<Register> {
    let Some(counted) = count.cash().filter(|cash| *cash <= money::MAX_TOTAL) else {
        invalid!(counted_cash => "too_large");
    };

    let register = db::transaction_with_attempts(ATTEMPTS, async |_| {
        let mut register = Register::find_or_fail(register.id).await?;
        member.authorize(RegisterPolicy::close, &register).await?;
        let summary = summary(&register).await?;
        let breakdown = match &count {
            Count::Total(_) => None,
            Count::Denominations(counts) => Some(CountBreakdown(counts.clone())),
        };

        update!(register {
            closed_at: Some(laravel::now()),
            closed_by_user_id: Some(member.user_id),
            expected_cash: Some(summary.expected_cash),
            counted_cash: Some(counted),
            totals: Some(summary.totals),
            count_breakdown: breakdown,
            note: note.clone(),
        })
        .await?;

        Ok(register)
    })
    .await?;

    let label = format!("#{}", register.id);
    let difference = money::plain(register.difference().unwrap_or(0));
    activity::log(
        "register.closed",
        Some(("register", register.id, &label)),
        Some(&difference),
    )
    .await;

    Ok(register)
}

pub async fn sales(register: &Register) -> laravel::Result<Vec<Sale>> {
    Ok(Payment::query()
        .filter(Payment::register_id.eq(register.id))
        .with(Payment::invoice)
        .order_by(Payment::id)
        .get()
        .await?
        .iter()
        .map(|payment| Sale {
            payment_id: payment.id,
            invoice_id: payment.invoice.id,
            invoice_number: payment.invoice.number().to_owned(),
            method: payment.method,
            amount: payment.amount,
            paid_at: payment.created_at,
            reversed: payment.reversed_at.is_some(),
        })
        .collect())
}

/// What the register took and should hold: live while it is open, frozen once it is closed.
pub async fn figures(register: &Register) -> laravel::Result<Summary> {
    match (&register.totals, register.expected_cash) {
        (Some(totals), Some(expected_cash)) if !register.is_open() => Ok(Summary {
            totals: totals.clone(),
            expected_cash,
        }),
        _ => summary(register).await,
    }
}
