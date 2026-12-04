use laravel::inertia;
use laravel::prelude::*;

use crate::actions;
use crate::http::handlers::invoices;
use crate::models::{Invoice, TenantUser};

pub async fn store(invoice: Invoice) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    let invoice = actions::invoices::finalize(&member, &invoice).await?;
    inertia::flash("status", "finalized")?;

    Ok(redirect!(invoices::show, &invoice))
}
