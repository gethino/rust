//! LYD amounts are stored as whole dirhams (1.000 LYD = 1000) and quantities as thousandths
//! (1.5 kg = 1500), so every calculation stays in integers.

use laravel::numeric::Decimal;

pub const MILLI: i64 = 1000;

/// The largest invoice subtotal in dirhams (one trillion LYD). It stays below 2^53, so browsers add it up exactly.
pub const MAX_TOTAL: i64 = 1_000_000_000_000_000;

/// Convert a validated decimal (at most three decimal places) to thousandths: dirhams for money.
pub fn to_milli(value: &Decimal) -> Option<i64> {
    (value * &Decimal::from(MILLI as usize)).round(0).to_i64()
}

/// A line's total in dirhams: quantity (thousandths) × unit price (dirhams), rounded half up.
pub fn line_total(quantity: i64, unit_price: i64) -> Option<i64> {
    let product = i128::from(quantity) * i128::from(unit_price);
    let half = i128::from(MILLI / 2);
    let rounded = if product >= 0 {
        (product + half) / i128::from(MILLI)
    } else {
        (product - half) / i128::from(MILLI)
    };

    i64::try_from(rounded).ok()
}

/// Thousandths as plain text, e.g. 12500 -> "12.500".
pub fn plain(milli: i64) -> String {
    format!("{}.{:03}", milli / MILLI, milli % MILLI)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn converts_decimals_to_thousandths() {
        let cases = [
            ("0", 0),
            ("1", 1000),
            ("12.5", 12_500),
            ("0.001", 1),
            ("1234.567", 1_234_567),
        ];

        for (text, milli) in cases {
            assert_eq!(to_milli(&text.parse().unwrap()), Some(milli), "{text}");
        }
    }

    #[test]
    fn line_totals_round_half_up_to_the_dirham() {
        assert_eq!(line_total(1500, 12_500), Some(18_750));
        assert_eq!(line_total(1000, 1), Some(1));
        assert_eq!(line_total(500, 1), Some(1), "0.5 dirham rounds up");
        assert_eq!(line_total(499, 1), Some(0));
        assert_eq!(line_total(333, 1000), Some(333));
        assert_eq!(line_total(1, 1_499), Some(1));
        assert_eq!(line_total(1, 1_500), Some(2));
        assert_eq!(line_total(0, 99_999), Some(0));
    }

    #[test]
    fn line_totals_that_overflow_are_rejected() {
        assert_eq!(line_total(i64::MAX, i64::MAX), None);
        assert_eq!(
            line_total(1_000_000_000, 1_000_000_000_000),
            Some(1_000_000_000_000_000_000)
        );
    }
}
