//! Invoice PDFs, typeset natively with Typst from the templates in `resources/pdf/`.

mod document;
pub mod html;
mod report;
mod world;

use laravel::prelude::*;
use laravel::task;
use serde::{Deserialize, Serialize};
use typst::diag::SourceDiagnostic;

use document::Labels;
pub use document::{Company, InvoiceDocument, Letterhead, Logo, date, money};
pub use report::{Column, ReportDocument, ReportLabels, Table, joined};
use world::InvoiceWorld;

use crate::support::dates;

#[derive(Clone, Copy, Debug, Default, PartialEq, Serialize, Deserialize, Enum)]
#[serde(rename_all = "snake_case")]
pub enum PdfTemplate {
    #[default]
    Minimal,
    Classic,
    Receipt,
}

impl PdfTemplate {
    pub const ALL: [Self; 3] = [Self::Minimal, Self::Classic, Self::Receipt];

    fn name(self) -> &'static str {
        match self {
            Self::Minimal => "minimal",
            Self::Classic => "classic",
            Self::Receipt => "receipt",
        }
    }

    fn source(self) -> &'static str {
        match self {
            Self::Minimal => include_str!("../../resources/pdf/minimal.typ"),
            Self::Classic => include_str!("../../resources/pdf/classic.typ"),
            Self::Receipt => include_str!("../../resources/pdf/receipt.typ"),
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("the `{template}` PDF template failed: {message}")]
pub struct RenderFailed {
    template: &'static str,
    message: String,
}

/// Typeset one or many invoices into a single PDF, each invoice starting on a new page.
pub async fn render(
    template: PdfTemplate,
    letterhead: &Letterhead,
    invoices: &[InvoiceDocument],
) -> laravel::Result<Vec<u8>> {
    let content = serde_json::json!({ "invoices": invoices });

    typeset(template.name(), template.source(), letterhead, content).await
}

/// Typeset a report on A4 pages under the company's letterhead.
pub async fn render_report(letterhead: &Letterhead, report: &ReportDocument) -> laravel::Result<Vec<u8>> {
    let content = serde_json::json!({ "report": report });

    typeset(
        "report",
        include_str!("../../resources/pdf/report.typ"),
        letterhead,
        content,
    )
    .await
}

async fn typeset(
    template: &'static str,
    source: &'static str,
    letterhead: &Letterhead,
    content: serde_json::Value,
) -> laravel::Result<Vec<u8>> {
    let logo = letterhead
        .logo
        .as_ref()
        .map(|logo| (format!("logo.{}", logo.extension), logo.bytes.clone()));
    let mut data = serde_json::json!({
        "lang": letterhead.locale,
        "labels": Labels::of(letterhead.locale),
        "company": letterhead.company,
        "logo": logo.as_ref().map(|(name, _)| format!("/{name}")),
    });
    if let (Some(data), serde_json::Value::Object(content)) = (data.as_object_mut(), content) {
        data.extend(content);
    }
    let world = InvoiceWorld::new(source, serde_json::to_vec(&data)?, logo, dates::today());

    task::spawn_blocking(move || compile(template, &world)).await?
}

fn compile(template: &'static str, world: &InvoiceWorld) -> laravel::Result<Vec<u8>> {
    let pdf = typst::compile(world)
        .output
        .and_then(|document| typst_pdf::pdf(&document, &typst_pdf::PdfOptions::default()))
        .map_err(|errors| failed(template, world, &errors));

    // Typst memoizes across compilations; drop what recent renders haven't reused so the cache can't grow forever...
    typst::comemo::evict(10);

    Ok(pdf?)
}

fn failed(template: &'static str, world: &InvoiceWorld, errors: &[SourceDiagnostic]) -> RenderFailed {
    let message = errors
        .iter()
        .map(|error| match world.line(error.span) {
            Some((path, line)) => format!("{} at {path}:{line}", error.message),
            None => error.message.to_string(),
        })
        .collect::<Vec<_>>()
        .join("; ");
    tracing::error!(template, %message, "typst failed to render a PDF");

    RenderFailed { template, message }
}
