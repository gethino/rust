//! An amount of Libyan dinars written out in words, for the line under an invoice total.

use crate::models::Locale;
use crate::support::money::MILLI;

/// `2_632_500` dirhams → "ألفان وستمائة واثنان وثلاثون ديناراً ليبياً وخمسمائة درهم".
pub fn amount(dirhams: i64, locale: Locale) -> String {
    let dirhams = dirhams.unsigned_abs();
    let dinars = dirhams / MILLI as u64;
    let fils = dirhams % MILLI as u64;

    match locale {
        Locale::Ar => in_arabic(dinars, fils),
        Locale::En => in_english(dinars, fils),
    }
}

const ONES: [&str; 20] = [
    "",
    "واحد",
    "اثنان",
    "ثلاثة",
    "أربعة",
    "خمسة",
    "ستة",
    "سبعة",
    "ثمانية",
    "تسعة",
    "عشرة",
    "أحد عشر",
    "اثنا عشر",
    "ثلاثة عشر",
    "أربعة عشر",
    "خمسة عشر",
    "ستة عشر",
    "سبعة عشر",
    "ثمانية عشر",
    "تسعة عشر",
];
const TENS: [&str; 10] = [
    "",
    "",
    "عشرون",
    "ثلاثون",
    "أربعون",
    "خمسون",
    "ستون",
    "سبعون",
    "ثمانون",
    "تسعون",
];
const HUNDREDS: [&str; 10] = [
    "",
    "مائة",
    "مائتان",
    "ثلاثمائة",
    "أربعمائة",
    "خمسمائة",
    "ستمائة",
    "سبعمائة",
    "ثمانمائة",
    "تسعمائة",
];

/// Singular, dual and plural of a counted noun.
type Forms = (&'static str, &'static str, &'static str);

const THOUSAND: Forms = ("ألف", "ألفان", "آلاف");
const MILLION: Forms = ("مليون", "مليونان", "ملايين");
const BILLION: Forms = ("مليار", "ملياران", "مليارات");

/// A noun counted in words: exactly one, exactly two, three to ten (plural), then singular again, in the accusative
/// after most numbers and in the genitive after a round one (a hundred, a thousand).
struct Nouns {
    one: &'static str,
    two: &'static str,
    plural: &'static str,
    accusative: &'static str,
    genitive: &'static str,
}

const DINAR: Nouns = Nouns {
    one: "دينار ليبي واحد",
    two: "ديناران ليبيان",
    plural: "دنانير ليبية",
    accusative: "ديناراً ليبياً",
    genitive: "دينار ليبي",
};
const DIRHAM: Nouns = Nouns {
    one: "درهم واحد",
    two: "درهمان",
    plural: "دراهم",
    accusative: "درهماً",
    genitive: "درهم",
};

fn in_arabic(dinars: u64, fils: u64) -> String {
    let mut parts = Vec::new();
    if dinars > 0 {
        parts.push(counted(dinars, DINAR));
    }
    if fils > 0 {
        parts.push(counted(fils, DIRHAM));
    }
    if parts.is_empty() {
        return "صفر دينار ليبي".to_owned();
    }

    join_with_and(parts)
}

fn counted(n: u64, nouns: Nouns) -> String {
    let noun = match n {
        1 => return nouns.one.to_owned(),
        2 => return nouns.two.to_owned(),
        _ if (3..=10).contains(&(n % 100)) => nouns.plural,
        _ if n.is_multiple_of(100) => nouns.genitive,
        _ => nouns.accusative,
    };

    format!("{} {noun}", arabic(n))
}

fn arabic(n: u64) -> String {
    let mut parts = Vec::new();
    for (count, forms) in [
        (n / 1_000_000_000, BILLION),
        (n / 1_000_000 % 1000, MILLION),
        (n / 1000 % 1000, THOUSAND),
    ] {
        if count > 0 {
            parts.push(scaled(count, forms));
        }
    }
    if !n.is_multiple_of(1000) {
        parts.push(under_thousand(n % 1000));
    }

    join_with_and(parts)
}

fn scaled(count: u64, forms: Forms) -> String {
    match count {
        1 => forms.0.to_owned(),
        2 => forms.1.to_owned(),
        _ if (3..=10).contains(&(count % 100)) => format!("{} {}", under_thousand(count), forms.2),
        _ => format!("{} {}", under_thousand(count), forms.0),
    }
}

fn under_thousand(n: u64) -> String {
    let mut parts = Vec::new();
    if n >= 100 {
        parts.push(HUNDREDS[(n / 100) as usize].to_owned());
    }

    let rest = (n % 100) as usize;
    if rest >= 20 && !rest.is_multiple_of(10) {
        parts.push(format!("{} و{}", ONES[rest % 10], TENS[rest / 10]));
    } else if rest >= 20 {
        parts.push(TENS[rest / 10].to_owned());
    } else if rest > 0 {
        parts.push(ONES[rest].to_owned());
    }

    join_with_and(parts)
}

fn join_with_and(parts: Vec<String>) -> String {
    parts
        .into_iter()
        .reduce(|joined, part| format!("{joined} و{part}"))
        .unwrap_or_default()
}

fn in_english(dinars: u64, fils: u64) -> String {
    let mut parts = Vec::new();
    if dinars > 0 {
        parts.push(format!(
            "{} Libyan dinar{}",
            english(dinars),
            if dinars == 1 { "" } else { "s" }
        ));
    }
    if fils > 0 {
        parts.push(format!("{} dirham{}", english(fils), if fils == 1 { "" } else { "s" }));
    }
    if parts.is_empty() {
        return "Zero Libyan dinars".to_owned();
    }

    let mut words = parts.join(" and ");
    words[..1].make_ascii_uppercase();

    words
}

const SMALL: [&str; 20] = [
    "",
    "one",
    "two",
    "three",
    "four",
    "five",
    "six",
    "seven",
    "eight",
    "nine",
    "ten",
    "eleven",
    "twelve",
    "thirteen",
    "fourteen",
    "fifteen",
    "sixteen",
    "seventeen",
    "eighteen",
    "nineteen",
];
const TENS_EN: [&str; 10] = [
    "", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety",
];

fn english(n: u64) -> String {
    let mut parts = Vec::new();
    for (count, name) in [
        (n / 1_000_000_000, "billion"),
        (n / 1_000_000 % 1000, "million"),
        (n / 1000 % 1000, "thousand"),
    ] {
        if count > 0 {
            parts.push(format!("{} {name}", english_under_thousand(count)));
        }
    }

    let rest = n % 1000;
    if rest > 0 {
        let words = english_under_thousand(rest);
        let needs_and = !parts.is_empty() && rest < 100;
        parts.push(if needs_and { format!("and {words}") } else { words });
    }

    parts.join(" ")
}

fn english_under_thousand(n: u64) -> String {
    let rest = (n % 100) as usize;
    let tens = if rest >= 20 {
        match rest % 10 {
            0 => TENS_EN[rest / 10].to_owned(),
            unit => format!("{}-{}", TENS_EN[rest / 10], SMALL[unit]),
        }
    } else {
        SMALL[rest].to_owned()
    };

    match (n / 100, rest) {
        (0, _) => tens,
        (hundreds, 0) => format!("{} hundred", SMALL[hundreds as usize]),
        (hundreds, _) => format!("{} hundred and {tens}", SMALL[hundreds as usize]),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn writes_arabic_amounts() {
        let cases = [
            (0, "صفر دينار ليبي"),
            (1_000, "دينار ليبي واحد"),
            (2_000, "ديناران ليبيان"),
            (5_000, "خمسة دنانير ليبية"),
            (11_000, "أحد عشر ديناراً ليبياً"),
            (125_000, "مائة وخمسة وعشرون ديناراً ليبياً"),
            (2_632_500, "ألفان وستمائة واثنان وثلاثون ديناراً ليبياً وخمسمائة درهم"),
            (500, "خمسمائة درهم"),
            (3_000_000, "ثلاثة آلاف دينار ليبي"),
            (1_001_000, "ألف وواحد ديناراً ليبياً"),
        ];

        for (dirhams, words) in cases {
            assert_eq!(amount(dirhams, Locale::Ar), words, "{dirhams}");
        }
    }

    #[test]
    fn writes_english_amounts() {
        let cases = [
            (0, "Zero Libyan dinars"),
            (1_000, "One Libyan dinar"),
            (
                2_632_500,
                "Two thousand six hundred and thirty-two Libyan dinars and five hundred dirhams",
            ),
            (1_000_001_000, "One million and one Libyan dinars"),
            (45_000, "Forty-five Libyan dinars"),
        ];

        for (dirhams, words) in cases {
            assert_eq!(amount(dirhams, Locale::En), words, "{dirhams}");
        }
    }
}
