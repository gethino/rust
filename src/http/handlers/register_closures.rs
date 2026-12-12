use laravel::inertia::{self, Page, props};
use laravel::numeric::Decimal;
use laravel::prelude::*;
use laravel::validation::invalid;

use crate::actions::registers::{self as actions, Count};
use crate::http::handlers::registers::{self, RegisterRow};
use crate::models::{CountMode, DENOMINATIONS, Register, RegisterPolicy, TenantUser};
use crate::support::money;

#[laravel::input]
#[validate(authenticated)]
pub struct CloseRegister {
    #[validate(
        decimal(0, 3).message("money"),
        min_value(0).message("not_negative"),
        max_value(1_000_000_000).message("too_large"),
        invalid = "money"
    )]
    counted_cash: Option<Decimal>,
    #[serde(default)]
    counts: Vec<DenominationCount>,
    #[validate(max_length(500).message("too_long::max"))]
    note: Option<String>,
}

#[laravel::input]
pub struct DenominationCount {
    denomination: i64,
    #[validate(max_value(100_000).message("too_large"))]
    count: u64,
}

impl CloseRegister {
    fn count(self, mode: CountMode) -> laravel::Result<(Count, Option<String>)> {
        let note = self
            .note
            .map(|note| note.trim().to_owned())
            .filter(|note| !note.is_empty());

        match mode {
            CountMode::Total => {
                let Some(counted) = self.counted_cash.as_ref().and_then(money::to_milli) else {
                    invalid!(counted_cash => "required");
                };

                Ok((Count::Total(counted), note))
            }
            CountMode::Denominations => {
                let mut counts = Vec::new();
                for line in self.counts {
                    if !DENOMINATIONS.contains(&line.denomination)
                        || counts.iter().any(|(seen, _)| *seen == line.denomination)
                    {
                        invalid!(counts => "denomination");
                    }
                    counts.push((line.denomination, line.count));
                }

                Ok((Count::Denominations(counts), note))
            }
        }
    }
}

pub async fn create(register: Register) -> laravel::Result<Page> {
    let member = TenantUser::current().await?;
    member.authorize(RegisterPolicy::close, &register).await?;

    let summary = actions::summary(&register).await?;
    let names = registers::user_names(&[register.cashier_user_id]).await?;

    Ok(inertia::render(
        "registers/Close",
        props! {
            register => RegisterRow::new(&register, &names),
            totals => summary.totals,
            expected_cash => summary.expected_cash,
            count_mode => member.tenant.register_count_mode,
            denominations => DENOMINATIONS,
        },
    ))
}

pub async fn store(register: Register, Valid(form): Valid<CloseRegister>) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(RegisterPolicy::close, &register).await?;

    let (count, note) = form.count(member.tenant.register_count_mode)?;
    actions::close(&member, &register, count, note).await?;
    inertia::flash("status", "register_closed")?;

    Ok(Redirect::to(format!("/registers/{}", register.id)))
}
