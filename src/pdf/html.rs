//! A company's own HTML invoice layout: a Jinja template (`{{ invoice.number }}`, `{% for item in invoice.items %}`)
//! filled with the same values the PDF templates print.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use minijinja::{Environment, UndefinedBehavior, Value};

use super::document::{InvoiceDocument, Labels, Letterhead};
use crate::models::Locale;

/// What a company starts from; its leading comment lists every placeholder.
pub const SAMPLE: &str = include_str!("../../resources/pdf/sample.jinja");

fn environment() -> Environment<'static> {
    let mut environment = Environment::new();
    environment.set_undefined_behavior(UndefinedBehavior::Chainable);

    environment
}

/// Syntax errors only; a placeholder that doesn't exist prints as nothing.
pub fn check(source: &str) -> Result<(), minijinja::Error> {
    environment().template_from_str(source).map(drop)
}

pub fn render(source: &str, letterhead: &Letterhead, invoice: &InvoiceDocument) -> laravel::Result<String> {
    let logo = letterhead.logo.as_ref().map(|logo| {
        let kind = if logo.extension == "png" { "png" } else { "jpeg" };
        format!("data:image/{kind};base64,{}", STANDARD.encode(&logo.bytes))
    });
    let data = serde_json::json!({
        "lang": letterhead.locale,
        "dir": if letterhead.locale == Locale::Ar { "rtl" } else { "ltr" },
        "labels": Labels::of(letterhead.locale),
        "company": letterhead.company,
        "logo": logo,
        "invoice": invoice,
    });

    let data = without_nulls(data);

    // The `.html` name turns on auto-escaping, so customer-typed text can't inject markup.
    Ok(environment().render_named_str("invoice.html", source, Value::from_serialize(&data))?)
}

/// A missing value must print as nothing, but minijinja prints JSON `null` as "None".
fn without_nulls(value: serde_json::Value) -> serde_json::Value {
    use serde_json::Value;

    match value {
        Value::Object(map) => Value::Object(
            map.into_iter()
                .filter(|(_, value)| !value.is_null())
                .map(|(key, value)| (key, without_nulls(value)))
                .collect(),
        ),
        Value::Array(items) => Value::Array(items.into_iter().map(without_nulls).collect()),
        other => other,
    }
}
