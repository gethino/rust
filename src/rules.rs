use std::io::Cursor;

use crate::pdf::html;
use image::ImageReader;
use laravel::validation::{Field, InputValue, RuleError, ValidationRule};

/// Fails its field with `key`. A `rules` hook adds it once a check that spans several fields, or the
/// record in the URL, has already failed, so the error shows with every other field's on the first submit.
pub struct Rejected(pub &'static str);

impl ValidationRule for Rejected {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        Err(field.reject(self.0))
    }

    fn implicit(&self) -> bool {
        true
    }
}

/// Rejects a company HTML layout whose placeholders don't parse, with its line in `template:{line}`.
pub struct HtmlTemplate;

impl ValidationRule for HtmlTemplate {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        match field.value.and_then(InputValue::as_str).map(html::check) {
            Some(Err(error)) => Err(field.reject(format!("template:{}", error.line().unwrap_or(1)))),
            _ => Ok(()),
        }
    }
}

/// Rejects an uploaded image wider or taller than this many pixels with `dimensions:{max}`, reading only its header.
/// A small compressed file can still decode to hundreds of megabytes, and every PDF render decodes the logo. Files
/// that aren't images, such as a PDF receipt, pass.
pub struct MaxPixels(pub u32);

impl ValidationRule for MaxPixels {
    async fn validate(&self, field: &Field<'_>) -> Result<(), RuleError> {
        let Some(file) = field.value.and_then(InputValue::as_file) else {
            return Ok(());
        };
        if !file.content_type().is_some_and(|kind| kind.starts_with("image/")) {
            return Ok(());
        }
        let dimensions = ImageReader::new(Cursor::new(file.bytes().await?))
            .with_guessed_format()?
            .into_dimensions();

        match dimensions {
            Ok((width, height)) if width <= self.0 && height <= self.0 => Ok(()),
            _ => Err(field.reject(format!("dimensions:{}", self.0))),
        }
    }
}
