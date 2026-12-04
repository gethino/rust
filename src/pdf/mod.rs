//! Invoice PDFs, typeset natively with Typst from the templates in `resources/pdf/`.

mod document;
mod world;

use laravel::prelude::*;
use laravel::task;
use serde::{Deserialize, Serialize};
use typst::diag::SourceDiagnostic;

use document::Labels;
pub use document::{Company, InvoiceDocument, Letterhead, Logo};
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

    fn source(self) -> &'static str {
        match self {
            Self::Minimal => include_str!("../../resources/pdf/minimal.typ"),
            Self::Classic => include_str!("../../resources/pdf/classic.typ"),
            Self::Receipt => include_str!("../../resources/pdf/receipt.typ"),
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("the `{template:?}` PDF template failed: {message}")]
pub struct RenderFailed {
    template: PdfTemplate,
    message: String,
}

/// Typeset one or many invoices into a single PDF, each invoice starting on a new page.
pub async fn render(
    template: PdfTemplate,
    letterhead: &Letterhead,
    invoices: &[InvoiceDocument],
) -> laravel::Result<Vec<u8>> {
    let logo = letterhead
        .logo
        .as_ref()
        .map(|logo| (format!("logo.{}", logo.extension), logo.bytes.clone()));
    let data = serde_json::to_vec(&serde_json::json!({
        "lang": letterhead.locale,
        "labels": Labels::of(letterhead.locale),
        "company": letterhead.company,
        "logo": logo.as_ref().map(|(name, _)| format!("/{name}")),
        "invoices": invoices,
    }))?;
    let world = InvoiceWorld::new(template.source(), data, logo, dates::today());

    task::spawn_blocking(move || typeset(template, &world)).await?
}

fn typeset(template: PdfTemplate, world: &InvoiceWorld) -> laravel::Result<Vec<u8>> {
    let pdf = typst::compile(world)
        .output
        .and_then(|document| typst_pdf::pdf(&document, &typst_pdf::PdfOptions::default()))
        .map_err(|errors| failed(template, world, &errors));

    // Typst memoizes across compilations; drop what recent renders haven't reused so the cache can't grow forever...
    typst::comemo::evict(10);

    Ok(pdf?)
}

fn failed(template: PdfTemplate, world: &InvoiceWorld, errors: &[SourceDiagnostic]) -> RenderFailed {
    let message = errors
        .iter()
        .map(|error| match world.line(error.span) {
            Some((path, line)) => format!("{} at {path}:{line}", error.message),
            None => error.message.to_string(),
        })
        .collect::<Vec<_>>()
        .join("; ");
    tracing::error!(?template, %message, "typst failed to render an invoice PDF");

    RenderFailed { template, message }
}
