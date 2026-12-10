//! A company's own HTML invoice layout: a Jinja template (`{{ invoice.number }}`, `{% for item in invoice.items %}`)
//! filled with the same values the PDF templates print.

use base64::Engine;
use base64::engine::general_purpose::STANDARD;
use minijinja::{Environment, UndefinedBehavior, Value};

use super::document::{InvoiceDocument, Labels, Letterhead};
use crate::models::Locale;

/// What a company starts from; its leading comment lists every placeholder.
pub const SAMPLE: &str = include_str!("../../resources/pdf/sample.jinja");

/// The 80 mm till receipt every company can print, whether or not it uploaded its own layout.
pub const RECEIPT: &str = include_str!("../../resources/pdf/receipt.jinja");

const AI_INSTRUCTIONS: &str = include_str!("../../resources/pdf/ai-instructions.md");

/// A prompt a company can give an AI model to write or change a layout that this renderer accepts. The field and label
/// lists come from the real structs, so they can't drift from what a template can use.
pub fn ai_instructions() -> String {
    let fields = |value: serde_json::Value| {
        value
            .as_object()
            .map(|object| {
                object
                    .keys()
                    .map(|key| format!("`{key}`"))
                    .collect::<Vec<_>>()
                    .join(", ")
            })
            .unwrap_or_default()
    };
    let labels = serde_json::to_value(Labels::of(Locale::En))
        .ok()
        .and_then(|value| value.as_object().cloned())
        .map(|object| {
            object
                .iter()
                .map(|(key, value)| format!("- `labels.{key}`: {}", value.as_str().unwrap_or_default()))
                .collect::<Vec<_>>()
                .join("\n")
        })
        .unwrap_or_default();

    AI_INSTRUCTIONS
        .replace(
            "{{INVOICE_FIELDS}}",
            &fields(serde_json::to_value(InvoiceDocument::example()).unwrap_or_default()),
        )
        .replace("{{LABELS}}", &labels)
        .replace("{{SAMPLE}}", SAMPLE.trim())
}

fn environment() -> Environment<'static> {
    let mut environment = Environment::new();
    environment.set_undefined_behavior(UndefinedBehavior::Chainable);
    environment.add_filter("compact", compact);

    environment
}

/// An amount without its trailing zero decimals: `6.500` prints as `6.5` and `15.000` as `15`.
fn compact(amount: &str) -> String {
    if amount.contains('.') {
        amount.trim_end_matches('0').trim_end_matches('.').to_owned()
    } else {
        amount.to_owned()
    }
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
