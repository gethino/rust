use laravel::inertia;
use laravel::prelude::*;

use crate::actions;
use crate::http::handlers::invoices;
use crate::models::{Invoice, InvoicePolicy, TenantUser};

pub async fn store(invoice: Invoice) -> laravel::Result<Redirect> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::finalize, &invoice).await?;

    let invoice = actions::invoices::finalize(invoice, &member.tenant).await?;
    inertia::flash("status", "finalized")?;

    Ok(redirect!(invoices::show, &invoice))
}
