use laravel::inertia;
use laravel::prelude::*;

use crate::actions;
use crate::http::handlers::invoices;
use crate::models::{Payment, PaymentPolicy, TenantUser};

pub async fn store(payment: Payment) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(PaymentPolicy::reverse, &payment).await?;

    let invoice = actions::invoices::reverse_payment(&member, payment).await?;
    inertia::flash("status", "payment_reversed")?;

    Ok(redirect!(invoices::show, &invoice))
}
