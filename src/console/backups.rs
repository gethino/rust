use laravel::console::{Console, command};
use laravel::container::Inject;

use crate::actions;
use crate::services::tenant_databases::TenantDatabases;

/// Back up every database and uploaded file now, replacing today's backup.
#[command("backups:run")]
async fn run_backups(databases: Inject<TenantDatabases>, console: &mut Console) -> laravel::Result<()> {
    let backup = actions::backups::run(&databases).await?;

    console.success(format!("Backed up to {}", backup.directory.display()));
    console.table(
        ["File", "Size"],
        backup.files.iter().map(|(path, size)| [path.clone(), kilobytes(*size)]),
    );

    Ok(())
}

fn kilobytes(bytes: u64) -> String {
    format!("{:.1} KB", bytes as f64 / 1024.0)
}
