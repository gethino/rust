//! LYD amounts are stored as whole dirhams: 1.000 LYD = 1000.

use laravel::numeric::Decimal;

pub const DIRHAMS_PER_DINAR: i64 = 1000;

/// Convert a validated amount (at most three decimal places) to dirhams.
pub fn to_dirhams(amount: &Decimal) -> Option<i64> {
    (amount * &Decimal::from(DIRHAMS_PER_DINAR as usize)).round(0).to_i64()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_dinars_to_dirhams() {
        let cases = [
            ("0", 0),
            ("1", 1000),
            ("12.5", 12_500),
            ("0.001", 1),
            ("1234.567", 1_234_567),
        ];

        for (text, dirhams) in cases {
            assert_eq!(to_dirhams(&text.parse().unwrap()), Some(dirhams), "{text}");
        }
    }
}
