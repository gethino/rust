mod admin;
mod backups;
mod import;
mod inspire;
mod mail;
mod tenants;

use laravel::container::Inject;
use laravel::schedule::{self, Schedule};

use crate::actions;
use crate::services::tenant_databases::TenantDatabases;

#[schedule::tasks]
fn schedule(schedule: &mut Schedule) {
    schedule.command("inspire").hourly();
    schedule.call(prune_exports).hourly();
    schedule.call(prune_activities).daily_at("01:15");
    // Libya keeps UTC+2 all year, so 00:30 UTC is 02:30 in Tripoli...
    schedule.call(back_up).daily_at("00:30");
}

async fn prune_activities() -> laravel::Result<()> {
    crate::activity::prune().await.map(|_| ())
}

async fn prune_exports(databases: Inject<TenantDatabases>) -> laravel::Result<()> {
    actions::exports::prune(&databases).await
}

/// Tonight's backup, then drop the ones past the last fourteen days.
async fn back_up(databases: Inject<TenantDatabases>) -> laravel::Result<()> {
    let backup = actions::backups::run(&databases).await;
    actions::backups::prune().await?;

    backup.map(|_| ())
}
