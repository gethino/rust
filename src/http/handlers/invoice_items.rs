use laravel::prelude::*;

use crate::http::handlers::invoices::{ItemRow, load_items};
use crate::models::{Invoice, InvoicePolicy, TenantUser};

/// An invoice's line items alone, for the quick look in lists.
pub async fn index(mut invoice: Invoice) -> laravel::Result<Json<Vec<ItemRow>>> {
    let member = TenantUser::current().await?;
    member.authorize(InvoicePolicy::view, &invoice).await?;
    load_items(&mut invoice).await?;

    Ok(Json(invoice.items.iter().map(ItemRow::from).collect()))
}
