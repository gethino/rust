use laravel::model::model;
use laravel::time::Timestamp;

use crate::models::Locale;

/// Someone who asked, on the public site, to hear when the app opens. Lives in the central database.
#[model(connection = "central")]
pub struct WaitlistEntry {
    pub id: u64,
    pub name: String,
    pub phone: String,
    pub business: Option<String>,
    pub locale: Locale,
    pub created_at: Timestamp,
}
