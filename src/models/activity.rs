use laravel::model::model;
use laravel::time::Timestamp;

/// An append-only record of who did what. Subjects keep a label so a row stays readable after the
/// record is gone, and `tenant_id` is empty for platform and sign-in events.
#[model(connection = "central")]
pub struct Activity {
    pub id: u64,
    pub tenant_id: Option<u64>,
    pub user_id: Option<u64>,
    pub impersonator_id: Option<u64>,
    pub action: String,
    pub subject_type: Option<String>,
    pub subject_id: Option<u64>,
    pub subject_label: Option<String>,
    pub detail: Option<String>,
    /// What an edit changed, as a JSON list of `{field, from, to}`; empty for actions that change nothing.
    pub changes: Option<String>,
    pub created_at: Timestamp,
}

impl Activity {
    /// The ids of `subject_type` records that one of `users` created, as far as the log remembers.
    pub async fn created_by(tenant_id: u64, subject_type: &str, users: &[u64]) -> laravel::Result<Vec<u64>> {
        if users.is_empty() {
            return Ok(Vec::new());
        }

        Ok(Self::query()
            .filter(
                Self::tenant_id.eq(tenant_id)
                    & Self::subject_type.eq(subject_type)
                    & Self::action.eq(format!("{subject_type}.created"))
                    & Self::user_id.is_in(users),
            )
            .get()
            .await?
            .into_iter()
            .filter_map(|entry| entry.subject_id)
            .collect())
    }
}
