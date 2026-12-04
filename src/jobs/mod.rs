use laravel::container::Inject;
use laravel::db;
use laravel::queue::{Queueable, job};

use crate::actions;
use crate::models::Tenant;
use crate::services::tenant_databases::TenantDatabases;

/// Build a bulk invoice export in its tenant's database.
#[derive(Queueable)]
pub struct ExportInvoices {
    pub tenant_id: u64,
    pub export_id: u64,
}

#[job(timeout = 10.minutes())]
impl ExportInvoices {
    async fn handle(self, databases: Inject<TenantDatabases>) -> laravel::Result<()> {
        let tenant = Tenant::find_or_fail(self.tenant_id).await?;
        let connection = databases.connect(&tenant).await?;

        db::using_connection(&connection, actions::exports::build(&tenant, self.export_id)).await
    }

    /// However the job failed for good (a render error, its timeout, a lost worker), the export shows as failed
    /// instead of preparing until it expires.
    pub async fn failed(self, error: &laravel::Error, databases: Inject<TenantDatabases>) -> laravel::Result<()> {
        let tenant = Tenant::find_or_fail(self.tenant_id).await?;
        let connection = databases.connect(&tenant).await?;

        db::using_connection(&connection, actions::exports::fail(self.export_id, error)).await
    }
}
