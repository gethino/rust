use laravel::prelude::*;
use laravel::storage::{self, FileResponse};

use crate::models::{Customer, Export, ExportPolicy, TenantUser};
use crate::support::dates;

/// Download a finished export. Only its requester sees it, and only until it expires.
pub async fn show(export: Export) -> laravel::Result<FileResponse> {
    let member = TenantUser::current().await?;
    member.authorize(ExportPolicy::download, &export).await?;

    if export.is_expired() {
        laravel::abort!(410);
    }
    let (true, Some(path)) = (export.is_downloadable(), &export.path) else {
        laravel::abort!(404);
    };

    let customer = Customer::find_or_fail(export.customer_id).await?;
    let created = dates::date_of(export.created_at);
    let name = format!("{}-invoices-{created}.{}", customer.name, export.format.extension());

    Ok(storage::download(path)?.name(name))
}
