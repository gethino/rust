mod inspire;
mod tenants;

use laravel::container::Inject;
use laravel::schedule::{self, Schedule};

use crate::actions;
use crate::services::tenant_databases::TenantDatabases;

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.call(prune_exports).hourly();
}

async fn prune_exports(databases: Inject<TenantDatabases>) -> laravel::Result<()> {
    actions::exports::prune(&databases).await
}
