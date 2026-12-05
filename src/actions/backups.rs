//! Daily copies of every database and every uploaded file, one folder per day under the `backups` config's path:
//! `central.sqlite`, `tenants/{id}.sqlite`, and the `logos/` and `receipts/` directories of the default disk.

use std::path::{Path, PathBuf};

use laravel::db::{self, AnyConnection};
use laravel::storage;
use laravel::stream::TryStreamExt;
use laravel::time::civil::Date;

use crate::config::backups::Backups;
use crate::models::Tenant;
use crate::services::tenant_databases::TenantDatabases;
use crate::support::dates;

/// How many daily backups to keep.
pub const KEEP: usize = 14;

const UPLOADS: [&str; 2] = ["logos", "receipts"];

/// A finished backup: its folder and each file in it, with its size in bytes.
pub struct Backup {
    pub directory: PathBuf,
    pub files: Vec<(String, u64)>,
}

/// Write today's backup, replacing one taken earlier today. It's built in a hidden folder that takes the day's name
/// only once every database and file was tried, so an interrupted run never passes for a backup. A database or
/// directory that can't be copied is reported and skipped, and the run fails at the end.
pub async fn run(databases: &TenantDatabases) -> laravel::Result<Backup> {
    let root = root();
    let today = dates::today();
    let partial = root.join(format!(".{today}.partial"));
    if tokio::fs::try_exists(&partial).await? {
        tokio::fs::remove_dir_all(&partial).await?;
    }
    tokio::fs::create_dir_all(partial.join("tenants")).await?;

    let mut failed = Vec::new();
    let central = async { vacuum_into(&db::connection("central")?, &partial.join("central.sqlite")).await };
    if let Err(error) = central.await {
        laravel::report(error.context("the central database can't be backed up"));
        failed.push("central".to_owned());
    }
    for tenant in Tenant::query().order_by(Tenant::id).get().await? {
        let copied = async {
            let connection = databases.connect(&tenant).await?;
            let target = partial.join(format!("tenants/{}.sqlite", tenant.id));

            vacuum_into(&db::connection(&connection)?, &target).await
        };
        if let Err(error) = copied.await {
            laravel::report(error.context(format!("tenant `{}`'s database can't be backed up", tenant.id)));
            failed.push(format!("tenant {}", tenant.id));
        }
    }
    for directory in UPLOADS {
        if let Err(error) = copy_uploads(directory, &partial).await {
            laravel::report(error.context(format!("the `{directory}` uploads can't be backed up")));
            failed.push(directory.to_owned());
        }
    }

    let directory = root.join(today.to_string());
    let previous = root.join(format!(".{today}.previous"));
    settle(&previous, &directory).await?;
    if tokio::fs::try_exists(&directory).await? {
        tokio::fs::rename(&directory, &previous).await?;
    }
    tokio::fs::rename(&partial, &directory).await?;
    settle(&previous, &directory).await?;

    if !failed.is_empty() {
        return Err(laravel::Error::msg(format!(
            "the backup in {} is missing {}",
            directory.display(),
            failed.join(", ")
        )));
    }

    Ok(Backup {
        files: files(&directory).await?,
        directory,
    })
}

/// Delete all but the newest [`KEEP`] daily backups, and any unfinished one from an earlier day. An earlier backup
/// that a re-run set aside but never replaced takes its day's name back.
pub async fn prune() -> laravel::Result<()> {
    let root = root();
    if !tokio::fs::try_exists(&root).await? {
        return Ok(());
    }

    let today = format!(".{}.partial", dates::today());
    let mut days = Vec::new();
    let mut entries = tokio::fs::read_dir(&root).await?;
    while let Some(entry) = entries.next_entry().await? {
        let name = entry.file_name().to_string_lossy().into_owned();
        if name.parse::<Date>().is_ok() {
            days.push(name);
        } else if name.ends_with(".partial") && name != today {
            tokio::fs::remove_dir_all(entry.path()).await?;
        } else if let Some(day) = name.strip_prefix('.').and_then(|name| name.strip_suffix(".previous"))
            && day.parse::<Date>().is_ok()
        {
            if settle(&entry.path(), &root.join(day)).await? {
                days.push(day.to_owned());
            }
        }
    }

    days.sort_unstable_by(|a, b| b.cmp(a));
    days.dedup();
    for day in days.iter().skip(KEEP) {
        tokio::fs::remove_dir_all(root.join(day)).await?;
    }

    Ok(())
}

/// Finish replacing a day's backup with the one set aside at `previous`: delete it once `directory` exists, or put it
/// back when a crash left the day without one. True when it was put back.
async fn settle(previous: &Path, directory: &Path) -> laravel::Result<bool> {
    if !tokio::fs::try_exists(previous).await? {
        return Ok(false);
    }
    if tokio::fs::try_exists(directory).await? {
        tokio::fs::remove_dir_all(previous).await?;
        return Ok(false);
    }
    tokio::fs::rename(previous, directory).await?;

    Ok(true)
}

/// The folder holding the daily backups.
pub fn root() -> PathBuf {
    laravel::config()
        .app
        .storage_path(&laravel::config().section::<Backups>().path)
}

/// A consistent copy of a live SQLite database, written while others keep using it.
async fn vacuum_into(connection: &AnyConnection, target: &Path) -> laravel::Result<()> {
    let target = target.display().to_string();

    db::query!(connection, "VACUUM INTO {target}").statement().await?;

    Ok(())
}

async fn copy_uploads(directory: &str, backup: &Path) -> laravel::Result<()> {
    let paths: Vec<String> = storage::all_files(directory)?.try_collect().await?;

    for path in paths {
        let target = backup.join(&path);
        if let Some(parent) = target.parent() {
            tokio::fs::create_dir_all(parent).await?;
        }
        tokio::fs::write(target, storage::get(&path).await?).await?;
    }

    Ok(())
}

/// Every file under `root`, by its path relative to it, with its size.
async fn files(root: &Path) -> laravel::Result<Vec<(String, u64)>> {
    let mut found = Vec::new();
    let mut pending = vec![root.to_path_buf()];

    while let Some(directory) = pending.pop() {
        let mut entries = tokio::fs::read_dir(&directory).await?;
        while let Some(entry) = entries.next_entry().await? {
            let metadata = entry.metadata().await?;
            if metadata.is_dir() {
                pending.push(entry.path());
            } else {
                let path = entry.path();
                let relative = path.strip_prefix(root).unwrap_or(&path);
                found.push((relative.display().to_string(), metadata.len()));
            }
        }
    }
    found.sort();

    Ok(found)
}
