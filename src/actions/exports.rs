use std::io::{Cursor, Write};

use laravel::db;
use laravel::model::{create, update};
use laravel::prelude::*;
use laravel::{storage, task};
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

use crate::jobs::ExportInvoices;
use crate::models::{
    Customer, Export, ExportFormat, ExportStatus, Invoice, InvoiceItem, StatusFilter, Tenant, TenantUser,
};
use crate::pdf::{self, InvoiceDocument, Letterhead, PdfTemplate};
use crate::services::tenant_databases::TenantDatabases;

/// Record a pending export of the customer's invoices that match `filter`, and queue the job that builds it.
pub async fn queue(
    member: &TenantUser,
    customer: &Customer,
    format: ExportFormat,
    template: PdfTemplate,
    filter: StatusFilter,
) -> laravel::Result<Export> {
    let export = create!(Export {
        user_id: member.user_id,
        customer_id: customer.id,
        format,
        template,
        status_filter: filter,
        expires_at: laravel::now() + 24.hours(),
    })
    .await?;

    ExportInvoices {
        tenant_id: member.tenant_id,
        export_id: export.id,
    }
    .dispatch()
    .await?;

    Ok(export)
}

/// Render the export's invoices and store the file, marking the export ready, or failed with the reason.
/// Runs on the tenant's connection.
pub async fn build(tenant: &Tenant, export_id: u64) -> laravel::Result<()> {
    let mut export = Export::find_or_fail(export_id).await?;

    match write(tenant, &export).await {
        Ok((path, invoice_count)) => {
            update!(export {
                status: ExportStatus::Ready,
                path: Some(path),
                invoice_count,
                error: None,
            })
            .await?;

            Ok(())
        }
        Err(error) => {
            update!(export {
                status: ExportStatus::Failed,
                error: Some(error.to_string()),
            })
            .await?;

            Err(error)
        }
    }
}

/// Delete every tenant's expired exports, files first.
pub async fn prune(databases: &TenantDatabases) -> laravel::Result<()> {
    for tenant in Tenant::query().order_by(Tenant::id).get().await? {
        let connection = databases.connect(&tenant).await?;

        db::using_connection(&connection, prune_expired()).await?;
    }

    Ok(())
}

async fn prune_expired() -> laravel::Result<()> {
    let expired = Export::query()
        .filter(Export::expires_at.le(laravel::now().timestamp()))
        .get()
        .await?;

    for export in expired {
        if let Some(path) = &export.path {
            storage::delete(path).await?;
        }
        export.delete().await?;
    }

    Ok(())
}

async fn write(tenant: &Tenant, export: &Export) -> laravel::Result<(String, i32)> {
    let invoices = Invoice::query()
        .with(Invoice::items.query(|items| items.order_by(InvoiceItem::position)))
        .filter(Invoice::customer_id.eq(export.customer_id))
        .filter(export.status_filter.condition())
        .order_by(Invoice::issue_date)
        .order_by(Invoice::id)
        .get()
        .await?;
    if invoices.is_empty() {
        return Err(laravel::Error::msg("no invoices match the export"));
    }

    let letterhead = Letterhead::of(tenant).await?;
    let documents: Vec<InvoiceDocument> = invoices
        .iter()
        .map(|invoice| InvoiceDocument::new(invoice, tenant.locale))
        .collect();

    let contents = match export.format {
        ExportFormat::Pdf => pdf::render(export.template, &letterhead, &documents).await?,
        ExportFormat::Zip => {
            let mut files = Vec::with_capacity(documents.len());
            for (invoice, document) in invoices.iter().zip(&documents) {
                let pdf = pdf::render(export.template, &letterhead, std::slice::from_ref(document)).await?;
                files.push((format!("{}.pdf", invoice.number()), pdf));
            }

            task::spawn_blocking(move || archive(files)).await??
        }
    };

    let path = format!("exports/{}/{}.{}", tenant.id, export.id, export.format.extension());
    storage::put(&path, contents).await?;

    Ok((path, invoices.len().try_into()?))
}

fn archive(files: Vec<(String, Vec<u8>)>) -> laravel::Result<Vec<u8>> {
    let options = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
    let mut zip = ZipWriter::new(Cursor::new(Vec::new()));

    for (name, contents) in files {
        zip.start_file(name, options)?;
        zip.write_all(&contents)?;
    }

    Ok(zip.finish()?.into_inner())
}
