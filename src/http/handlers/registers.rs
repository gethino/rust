use std::collections::HashMap;

use laravel::inertia::{self, Page, props};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::time::Timestamp;
use laravel::time::civil::Date;
use laravel::validation::invalid;
use serde::Serialize;

use crate::actions::registers as actions;
use crate::models::{Invoice, Payment, PaymentMethod, Permission, Register, RegisterPolicy, TenantUser, User};
use crate::support::dates;
use crate::support::money;
use crate::support::period::parse_month;

#[laravel::query]
#[derive(Serialize)]
pub struct RegisterFilters {
    /// `YYYY-MM`, or `all`; anything else means the current month.
    #[default]
    month: String,
    /// Managers only: one cashier's registers; 0 means everyone's.
    #[default]
    cashier: u64,
}

#[laravel::input]
#[validate(authenticated)]
pub struct OpenRegister {
    #[validate(
        required.message("required"),
        decimal(0, 3).message("money"),
        min_value(0).message("not_negative"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    opening_float: Decimal,
}

#[derive(Serialize)]
pub struct RegisterRow {
    pub id: u64,
    pub cashier: Option<String>,
    pub cashier_user_id: u64,
    pub opened_at: Timestamp,
    pub opened_on: Date,
    pub opening_float: i64,
    pub closed_at: Option<Timestamp>,
    pub expected_cash: Option<i64>,
    pub counted_cash: Option<i64>,
    pub difference: Option<i64>,
}

impl RegisterRow {
    pub fn new(register: &Register, names: &HashMap<u64, String>) -> Self {
        Self {
            id: register.id,
            cashier: names.get(&register.cashier_user_id).cloned(),
            cashier_user_id: register.cashier_user_id,
            opened_at: register.opened_at,
            opened_on: register.opened_on,
            opening_float: register.opening_float,
            closed_at: register.closed_at,
            expected_cash: register.expected_cash,
            counted_cash: register.counted_cash,
            difference: register.difference(),
        }
    }
}

pub async fn user_names(ids: &[u64]) -> laravel::Result<HashMap<u64, String>> {
    Ok(User::query()
        .filter(User::id.is_in(ids))
        .get()
        .await?
        .into_iter()
        .map(|user| (user.id, user.name))
        .collect())
}

pub async fn index(Query(mut filters): Query<RegisterFilters>) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(RegisterPolicy::view_any, ()).await?;

    let manager = member.can_do(Permission::RegistersManage);
    let cashier = if manager { filters.cashier } else { member.user_id };
    let month = if filters.month == "all" {
        None
    } else {
        let first = parse_month(&filters.month).unwrap_or_else(|| dates::today().first_of_month());
        filters.month = first.strftime("%Y-%m").to_string();
        Some(first)
    };

    let registers = Register::query()
        .filter(month.map(|first| Register::opened_on.ge(first) & Register::opened_on.le(first.last_of_month())))
        .filter((cashier > 0).then(|| Register::cashier_user_id.eq(cashier)))
        .order_by(Register::opened_at.desc())
        .order_by(Register::id.desc())
        .paginate(20)
        .await?
        .appends(&filters);
    let ids: Vec<u64> = registers
        .items()
        .iter()
        .map(|register| register.cashier_user_id)
        .collect();
    let names = user_names(&ids).await?;
    let registers = registers.map(|register| RegisterRow::new(&register, &names));

    Ok(inertia::render(
        "registers/Index",
        props! {
            registers,
            filters,
            cashiers => if manager { cashiers().await? } else { Vec::new() },
        },
    ))
}

#[derive(Serialize)]
struct Cashier {
    id: u64,
    name: String,
}

async fn cashiers() -> laravel::Result<Vec<Cashier>> {
    let ids: Vec<u64> = Register::query()
        .get()
        .await?
        .into_iter()
        .map(|register| register.cashier_user_id)
        .collect::<std::collections::BTreeSet<_>>()
        .into_iter()
        .collect();
    let mut names: Vec<_> = user_names(&ids)
        .await?
        .into_iter()
        .map(|(id, name)| Cashier { id, name })
        .collect();
    names.sort_by(|a, b| a.name.cmp(&b.name));

    Ok(names)
}

pub async fn store(Valid(form): Valid<OpenRegister>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let Some(opening_float) = money::to_milli(&form.opening_float) else {
        invalid!(opening_float => "money");
    };
    actions::open(&member, opening_float).await?;
    inertia::flash("status", "register_opened")?;

    Ok(Redirect::to("/pos"))
}

#[derive(Serialize)]
struct SaleRow {
    payment_id: u64,
    invoice_id: u64,
    invoice_number: String,
    method: PaymentMethod,
    amount: i64,
    paid_at: Timestamp,
    reversed: bool,
}

pub async fn show(register: Register) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(RegisterPolicy::view, &register).await?;

    let payments = Payment::query()
        .filter(Payment::register_id.eq(register.id))
        .with(Payment::invoice)
        .order_by(Payment::id)
        .get()
        .await?;
    let sales: Vec<SaleRow> = payments
        .iter()
        .map(|payment| {
            let invoice: &Invoice = &payment.invoice;

            SaleRow {
                payment_id: payment.id,
                invoice_id: invoice.id,
                invoice_number: invoice.number().to_owned(),
                method: payment.method,
                amount: payment.amount,
                paid_at: payment.created_at,
                reversed: payment.reversed_at.is_some(),
            }
        })
        .collect();

    let live = if register.is_open() {
        Some(actions::summary(&register).await?)
    } else {
        None
    };
    let (totals, expected_cash) = match (&live, &register.totals) {
        (Some(summary), _) => (Some(summary.totals.clone()), Some(summary.expected_cash)),
        (None, totals) => (totals.clone(), register.expected_cash),
    };
    let ids = [Some(register.cashier_user_id), register.closed_by_user_id]
        .into_iter()
        .flatten()
        .collect::<Vec<_>>();
    let names = user_names(&ids).await?;

    Ok(inertia::render(
        "registers/Show",
        props! {
            register => RegisterRow::new(&register, &names),
            closed_by => register.closed_by_user_id.and_then(|id| names.get(&id)),
            totals,
            expected_cash,
            count_breakdown => &register.count_breakdown,
            note => &register.note,
            sales,
            can_close => register.is_open() && RegisterPolicy::view(&member, &register),
            tenant_name => &member.tenant.name,
        },
    ))
}
