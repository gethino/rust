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
