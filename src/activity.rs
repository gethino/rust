use laravel::model::create;

use crate::models::Activity;

/// What an action was done to: its kind, id and a readable label such as an invoice number.
pub type Subject<'a> = (&'a str, u64, &'a str);

/// Record an action by the signed-in super admin against a company they are not acting inside.
pub async fn log_in(tenant_id: u64, action: &str, subject: Option<Subject<'_>>, detail: Option<&str>) {
    log_for(
        laravel::context::get("user_id"),
        Some(tenant_id),
        action,
        subject,
        detail,
    )
    .await;
}

/// Record an action by the signed-in user in the current company. A failed write is logged, never
/// raised, because the action it describes has already happened.
pub async fn log(action: &str, subject: Option<Subject<'_>>, detail: Option<&str>) {
    log_for(
        laravel::context::get("user_id"),
        laravel::context::get("tenant_id"),
        action,
        subject,
        detail,
    )
    .await;
}

/// Record an action for a given user and company, for requests that have no signed-in context (such as login).
pub async fn log_for(
    user_id: Option<u64>,
    tenant_id: Option<u64>,
    action: &str,
    subject: Option<Subject<'_>>,
    detail: Option<&str>,
) {
    let result = create!(Activity {
        tenant_id,
        user_id,
        impersonator_id: laravel::context::get::<u64>("impersonator_id"),
        action,
        subject_type: subject.map(|(kind, ..)| kind),
        subject_id: subject.map(|(_, id, _)| id),
        subject_label: subject.map(|(.., label)| label),
        detail,
        ip: laravel::context::get::<String>("ip"),
        created_at: laravel::now(),
    })
    .await;

    if let Err(error) = result {
        tracing::error!(%error, action, "could not record activity");
    }
}
