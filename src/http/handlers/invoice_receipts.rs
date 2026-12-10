use laravel::prelude::*;

use crate::http::handlers::invoice_html;
use crate::models::{Invoice, InvoicePolicy, TenantUser};
use crate::pdf::html;

/// The invoice as an 80 mm receipt page, ready for the browser's print dialog.
pub async fn show(mut invoice: Invoice) -> laravel::Result<Response> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::view, &invoice).await?;

    invoice_html::page(&member, &mut invoice, html::RECEIPT).await
}
