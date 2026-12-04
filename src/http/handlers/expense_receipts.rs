use laravel::prelude::*;
use laravel::storage::{self, FileResponse};

use crate::models::{Expense, ExpensePolicy, TenantUser};

/// The receipt shown inline, as the browser displays a photo or a PDF.
pub async fn show(expense: Expense) -> laravel::Result<FileResponse> {
    let member = TenantUser::current().await?;
    member.authorize(ExpensePolicy::view, &expense).await?;

    match &expense.receipt_path {
        Some(path) => storage::response(path),
        None => Err(laravel::abort(404)),
    }
}
