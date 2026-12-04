//! The business runs on Libyan time (UTC+2), so "today" is the date in Tripoli, not on the UTC clock:
//! just after midnight there it is still yesterday in UTC.

use laravel::time::Timestamp;
use laravel::time::civil::Date;
use laravel::validation::{Field, RuleError, ValidationRule};

pub const TIME_ZONE: &str = "Africa/Tripoli";

pub fn today() -> Date {
    date_of(laravel::now().timestamp())
}

/// The date in Tripoli at `moment`.
pub fn date_of(moment: Timestamp) -> Date {
    moment
        .in_tz(TIME_ZONE)
        .expect("Africa/Tripoli is in the bundled time zone database")
        .date()
}

/// Fails a date after [`today`] with `future_date`. Use instead of `today_or_before`, which compares with UTC.
pub struct NotFuture;

impl ValidationRule for NotFuture {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()?.parse::<Date>().ok()) {
            Some(date) if date > today() => Err(field.reject("future_date")),
            _ => Ok(()),
        }
    }
}
