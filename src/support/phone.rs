/// Normalize any phone number to WhatsApp-ready E.164 (`+` and digits), treating a leading `0` as Libyan.
pub fn normalize(phone: &str) -> String {
    let digits: String = phone.chars().filter(char::is_ascii_digit).collect();

    if phone.trim_start().starts_with('+') {
        format!("+{digits}")
    } else if let Some(international) = digits.strip_prefix("00") {
        format!("+{international}")
    } else if let Some(local) = digits.strip_prefix('0') {
        format!("+218{local}")
    } else {
        format!("+{digits}")
    }
}

/// E.164 allows at most 15 digits; anything under 8 can't be a reachable number.
pub fn is_valid(e164: &str) -> bool {
    (8..=15).contains(&e164.trim_start_matches('+').len())
}

/// The digits of a search term as they appear inside a stored number (`0912…` matches `+218912…`).
pub fn search_digits(term: &str) -> String {
    let digits: String = term.chars().filter(char::is_ascii_digit).collect();

    digits.trim_start_matches('0').to_owned()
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
    fn it_validates_length_and_extracts_search_digits() {
        assert!(is_valid("+218912345678"));
        assert!(!is_valid("+2189"));
        assert!(!is_valid("+2189123456789012"));
        assert_eq!(search_digits("091 234"), "91234");
        assert_eq!(search_digits("Ali"), "");
    }
}
