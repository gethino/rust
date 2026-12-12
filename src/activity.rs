use laravel::model::create;
use laravel::prelude::ToSpan;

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
    write(user_id, tenant_id, action, subject, detail, None).await;
}

/// Record an edit by the signed-in user along with what it changed; no changes records a plain entry.
pub async fn log_changes(action: &str, subject: Subject<'_>, changes: &[serde_json::Value]) {
    let changes = (!changes.is_empty()).then(|| serde_json::Value::from(changes).to_string());

    write(
        laravel::context::get("user_id"),
        laravel::context::get("tenant_id"),
        action,
        Some(subject),
        None,
        changes,
    )
    .await;
}

async fn write(
    user_id: Option<u64>,
    tenant_id: Option<u64>,
    action: &str,
    subject: Option<Subject<'_>>,
    detail: Option<&str>,
    changes: Option<String>,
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
        changes,
        created_at: laravel::now(),
    })
    .await;

    if let Err(error) = result {
        tracing::error!(%error, action, "could not record activity");
    }
}

/// Sign-in noise is only worth keeping for a while; everything else is kept for good.
const SHORT_LIVED: [&str; 3] = ["login", "login.failed", "password.reset_requested"];
const SHORT_LIVED_DAYS: i64 = 90;

pub async fn prune() -> laravel::Result<u64> {
    let cutoff = (laravel::now() - SHORT_LIVED_DAYS.days()).timestamp();

    Activity::query()
        .filter(Activity::action.is_in(SHORT_LIVED) & Activity::created_at.lt(cutoff))
        .delete()
        .await
}
