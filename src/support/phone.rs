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

#[cfg(test)]
mod tests {
    use super::normalize;

    #[test]
    fn it_normalizes_to_e164() {
        assert_eq!(normalize("091 234 5678"), "+218912345678");
        assert_eq!(normalize("00218-91-2345678"), "+218912345678");
        assert_eq!(normalize("+218 (91) 234-5678"), "+218912345678");
        assert_eq!(normalize("+44 20 7946 0958"), "+442079460958");
        assert_eq!(normalize("218912345678"), "+218912345678");
    }
}
