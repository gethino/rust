use laravel::inertia;
use laravel::prelude::*;

use crate::actions;
use crate::http::handlers::invoices;
use crate::models::{Invoice, InvoicePolicy, TenantUser};

pub async fn store(invoice: Invoice) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::cancel, &invoice).await?;

    let invoice = actions::invoices::cancel(invoice).await?;
    inertia::flash("status", "cancelled")?;

    Ok(redirect!(invoices::show, &invoice))
}
