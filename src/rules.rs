use laravel::validation::{Field, RuleError, ValidationRule};

/// Fails its field with `key`. A `rules` hook adds it once a check that spans several fields, or the
/// record in the URL, has already failed, so the error shows with every other field's on the first submit.
pub struct Rejected(pub &'static str);

impl ValidationRule for Rejected {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        Err(field.reject(self.0))
    }

    fn implicit(&self) -> bool {
        true
    }
}
