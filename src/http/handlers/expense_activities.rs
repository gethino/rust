use laravel::prelude::*;
use serde_json::Value;

use crate::http::handlers::activities;
use crate::models::{Expense, ExpensePolicy, TenantUser};

/// An expense's history, for its dialog.
pub async fn show(expense: Expense) -> laravel::Result<Json<Vec<Value>>> {
    let member = TenantUser::current().await?;
    member.authorize(ExpensePolicy::view, &expense).await?;

    Ok(Json(activities::of(member.tenant_id, "expense", expense.id).await?))
}
