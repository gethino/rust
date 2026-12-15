use laravel::prelude::*;

use crate::http::handlers::invoice_pdfs;
use crate::models::{Invoice, Tenant};

#[laravel::query]
pub struct SharedPdfOptions {
    #[default]
    download: bool,
}

/// The invoice's PDF behind a signed link, for customers who have no account. The signature covers the company and
/// invoice ids, so changing either number in the link is refused.
pub async fn show(
    tenant: Tenant,
    mut invoice: Invoice,
    Query(options): Query<SharedPdfOptions>,
) -> laravel::Result<Response> {
    let pdf = invoice_pdfs::typeset(&tenant, &mut invoice, None).await?;

    Ok(invoice_pdfs::respond(pdf, &invoice, options.download))
}
