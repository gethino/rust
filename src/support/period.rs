//! The dates a report covers, read leniently from the query string: anything missing or malformed falls back to the
//! current month in Libya, so a report link never fails.

use laravel::prelude::*;
use laravel::time::civil::Date;
use laravel::time::{Dates, ToSpan};
use serde::{Deserialize, Serialize};

use crate::models::Locale;
use crate::support::dates;

/// The longest custom period, in days, both ends included: a leap year.
const MAX_CUSTOM_DAYS: i64 = 366;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "lowercase")]
pub enum PeriodKind {
    #[default]
    Month,
    Year,
    Custom,
}

#[laravel::query]
pub struct PeriodQuery {
    period: Option<PeriodKind>,
    /// `YYYY-MM`.
    month: Option<String>,
    year: Option<i16>,
    from: Option<Date>,
    to: Option<Date>,
}

/// An inclusive range of dates, with the label the page and the PDF print for it.
#[derive(Clone, Debug, Serialize)]
pub struct Period {
    pub period: PeriodKind,
    /// `YYYY-MM`: the month shown, or the month of `from`.
    pub month: String,
    pub year: i16,
    pub from: Date,
    pub to: Date,
    pub label: String,
}

impl Period {
    pub fn resolve(query: &PeriodQuery, locale: Locale) -> Self {
        let today = dates::today();

        match query.period.unwrap_or_default() {
            PeriodKind::Month => {
                let month = query.month.as_deref().and_then(parse_month);
                Self::month(month.unwrap_or(today), locale)
            }
            PeriodKind::Year => {
                let year = query.year.and_then(|year| Date::new(year, 1, 1).ok());
                Self::year(year.unwrap_or(today))
            }
            PeriodKind::Custom => match (query.from, query.to) {
                (Some(from), Some(to)) if from <= to && from.diff_in_days(&to) < MAX_CUSTOM_DAYS => Self {
                    period: PeriodKind::Custom,
                    month: from.strftime("%Y-%m").to_string(),
                    year: from.year(),
                    from,
                    to,
                    label: format!("{from} – {to}"),
                },
                _ => Self::month(today, locale),
            },
        }
    }

    /// The calendar month holding `day`.
    pub fn month(day: Date, locale: Locale) -> Self {
        let from = day.first_of_month();

        Self {
            period: PeriodKind::Month,
            month: from.strftime("%Y-%m").to_string(),
            year: from.year(),
            from,
            to: from.last_of_month(),
            label: format!("{} {}", month_name(from.month(), locale), from.year()),
        }
    }

    /// The calendar year holding `day`.
    pub fn year(day: Date) -> Self {
        let from = day.first_of_year();

        Self {
            period: PeriodKind::Year,
            month: from.strftime("%Y-%m").to_string(),
            year: from.year(),
            from,
            to: from.last_of_year(),
            label: from.year().to_string(),
        }
    }

    pub fn is_year(&self) -> bool {
        self.period == PeriodKind::Year
    }

    /// The first day of each month the period touches, oldest first.
    pub fn months(&self) -> Vec<Date> {
        let mut months = Vec::new();
        let mut month = self.from.first_of_month();
        while month <= self.to {
            months.push(month);
            month = month.plus(1.month());
        }

        months
    }
}

/// `2026-11` → November 1st, 2026.
pub fn parse_month(text: &str) -> Option<Date> {
    let (year, month) = text.split_once('-')?;
    if year.len() != 4 || month.len() != 2 {
        return None;
    }

    Date::new(year.parse().ok()?, month.parse().ok()?, 1).ok()
}

pub fn month_name(month: i8, locale: Locale) -> &'static str {
    const ARABIC: [&str; 12] = [
        "يناير",
        "فبراير",
        "مارس",
        "أبريل",
        "مايو",
        "يونيو",
        "يوليو",
        "أغسطس",
        "سبتمبر",
        "أكتوبر",
        "نوفمبر",
        "ديسمبر",
    ];
    const ENGLISH: [&str; 12] = [
        "January",
        "February",
        "March",
        "April",
        "May",
        "June",
        "July",
        "August",
        "September",
        "October",
        "November",
        "December",
    ];
    let index = usize::try_from(month - 1).unwrap_or(0);

    match locale {
        Locale::Ar => ARABIC[index],
        Locale::En => ENGLISH[index],
    }
}

#[cfg(test)]
mod tests {
    use super::parse_month;
    use laravel::time::civil::date;

    #[test]
    fn it_parses_months() {
        assert_eq!(parse_month("2026-11"), Some(date(2026, 11, 1)));
        assert_eq!(parse_month("2026-13"), None);
        assert_eq!(parse_month("2026-1"), None);
        assert_eq!(parse_month("all"), None);
        assert_eq!(parse_month(""), None);
    }
}
