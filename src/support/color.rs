use laravel::validation::{Field, RuleError, ValidationRule};

/// The accent color a business starts with.
pub const DEFAULT_BRAND: &str = "#22b573";

/// `#RRGGBB` in lowercase, from what was typed with or without the `#`; None when it isn't a six-digit hex color.
pub fn normalize(text: &str) -> Option<String> {
    let hex = text.trim().trim_start_matches('#');

    (hex.len() == 6 && hex.chars().all(|c| c.is_ascii_hexdigit())).then(|| format!("#{}", hex.to_ascii_lowercase()))
}

/// Rejects text that isn't a six-digit hex color.
pub struct HexColor;

impl ValidationRule for HexColor {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(value) if normalize(value).is_none() => Err(field.reject("invalid")),
            _ => Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::normalize;

    #[test]
    fn it_accepts_six_digit_hex_colors_with_or_without_the_hash() {
        assert_eq!(normalize("#22B573").as_deref(), Some("#22b573"));
        assert_eq!(normalize(" 22b573 ").as_deref(), Some("#22b573"));
        assert_eq!(normalize("#fff"), None);
        assert_eq!(normalize("#22b57g"), None);
        assert_eq!(normalize("green"), None);
    }
}
