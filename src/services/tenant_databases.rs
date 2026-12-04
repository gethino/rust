use std::collections::HashSet;
use std::path::PathBuf;

use laravel::config::Section;
use laravel::config::database::ConnectionConfig;
use laravel::container::singleton;
use laravel::db;
use tokio::sync::Mutex;

use crate::config::tenancy::Tenancy;
use crate::models::Tenant;
use crate::tenant_migrations;

/// Registers each tenant's SQLite connection and migrates it the first time this process uses it. Every path to a
/// tenant's data (requests, jobs, commands, scheduled tasks) connects through here, so a deploy needs no boot hook:
/// a `booted` callback would also run before `migrate` has created the central tables.
pub struct TenantDatabases {
    directory: String,
    ready: Mutex<HashSet<u64>>,
}

#[singleton]
async fn tenant_databases(config: Section<Tenancy>) -> laravel::Result<TenantDatabases> {
    Ok(TenantDatabases {
        directory: config.database_path.clone(),
        ready: Mutex::default(),
    })
}

impl TenantDatabases {
    /// Where a new tenant's database file lives, relative to `storage/` unless the directory is absolute.
    pub fn path_for(&self, tenant_id: u64) -> String {
        format!("{}/{tenant_id}.sqlite", self.directory)
    }

    pub async fn connect(&self, tenant: &Tenant) -> laravel::Result<String> {
        let name = tenant.connection_name();
        let mut ready = self.ready.lock().await;

        if ready.contains(&tenant.id) {
            return Ok(name);
        }

        let path = Self::absolute(&tenant.db_path);
        if let Some(directory) = path.parent() {
            tokio::fs::create_dir_all(directory).await?;
        }

        db::manager().add_connection(
            &name,
            ConnectionConfig::new(format!(
                "sqlite://{}?mode=rwc&journal_mode=wal&synchronous=normal&busy_timeout=5000",
                path.display()
            )),
        );
        tenant_migrations::run(&name).await?;

        ready.insert(tenant.id);

        Ok(name)
    }

    pub fn absolute(db_path: &str) -> PathBuf {
        laravel::config().app.storage_path(db_path)
    }
}
