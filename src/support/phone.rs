use laravel::validation::{Field, RuleError, ValidationRule};

/// Normalize any phone number to WhatsApp-ready E.164 (`+` and digits).
/// Local Libyan forms (`091…`, `91…`) get +218, and a trunk 0 after +218 is dropped.
pub fn normalize(phone: &str) -> String {
    let digits: String = phone.chars().filter_map(ascii_digit).collect();

    let international = if phone.trim_start().starts_with('+') {
        digits
    } else if let Some(rest) = digits.strip_prefix("00") {
        rest.to_owned()
    } else if let Some(local) = digits.strip_prefix('0') {
        format!("218{local}")
    } else if is_libyan_mobile(&digits) {
        format!("218{digits}")
    } else {
        digits
    };

    match international.strip_prefix("2180") {
        Some(subscriber) => format!("+218{subscriber}"),
        None => format!("+{international}"),
    }
}

/// E.164 allows at most 15 digits; anything under 8 can't be a reachable number.
pub fn is_valid(e164: &str) -> bool {
    (8..=15).contains(&e164.trim_start_matches('+').len())
}

/// The digits of a search term as they appear inside a stored number (`0912…` matches `+218912…`).
pub fn search_digits(term: &str) -> String {
    let digits: String = term.chars().filter_map(ascii_digit).collect();

    digits.trim_start_matches('0').to_owned()
}

/// Arabic keyboards type Arabic-Indic (٠-٩) or Persian (۰-۹) digits.
fn ascii_digit(c: char) -> Option<char> {
    let zero = match c {
        '0'..='9' => '0',
        '٠'..='٩' => '٠',
        '۰'..='۹' => '۰',
        _ => return None,
    };

    char::from_digit(c as u32 - zero as u32, 10)
}

/// Libyan mobiles written without the trunk 0, such as `91 234 5678`.
fn is_libyan_mobile(digits: &str) -> bool {
    digits.len() == 9 && matches!(digits.as_bytes(), [b'9', b'1'..=b'5', ..])
}

/// Rejects text that doesn't normalize to a reachable number.
pub struct Phone;

impl ValidationRule for Phone {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(|value| value.as_str()) {
            Some(value) if !value.trim().is_empty() && !is_valid(&normalize(value)) => Err(field.reject("phone")),
            _ => Ok(()),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::{is_valid, normalize, search_digits};

    #[test]
    fn it_normalizes_to_e164() {
        assert_eq!(normalize("091 234 5678"), "+218912345678");
        assert_eq!(normalize("00218-91-2345678"), "+218912345678");
        assert_eq!(normalize("+218 (91) 234-5678"), "+218912345678");
        assert_eq!(normalize("+44 20 7946 0958"), "+442079460958");
        assert_eq!(normalize("218912345678"), "+218912345678");
    }

    #[test]
    fn it_understands_local_libyan_forms() {
        assert_eq!(normalize("91 234 5678"), "+218912345678");
        assert_eq!(normalize("+218 0912345678"), "+218912345678");
        assert_eq!(normalize("00218 091 234 5678"), "+218912345678");
        assert_eq!(normalize("٠٩١٢٣٤٥٦٧٨"), "+218912345678");
        assert_eq!(normalize("۰۹۱۲۳۴۵۶۷۸"), "+218912345678");
    }

    #[test]
    fn it_validates_length_and_extracts_search_digits() {
        assert!(is_valid("+218912345678"));
        assert!(!is_valid("+2189"));
        assert!(!is_valid("+2189123456789012"));
        assert_eq!(search_digits("091 234"), "91234");
        assert_eq!(search_digits("٠٩١٢"), "912");
        assert_eq!(search_digits("Ali"), "");
    }
}
