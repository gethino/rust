use app::actions::backups::{self, KEEP};
use app::models::{Expense, OWNER, Tenant};
use app::services::tenant_databases::TenantDatabases;
use app::testing::{in_tenant, member_of_new_tenant};
use laravel::config::database::ConnectionConfig;
use laravel::db;
use laravel::http::client::Attachment;
use laravel::model::create;
use laravel::storage;
use laravel::testing::prelude::*;
use laravel::time::Timestamp;

/// SQLite won't `VACUUM INTO` inside the transaction a `refresh_database` test wraps every connection in.
fn committing() -> Application {
    app::testing::committing()
}

/// How many expenses the SQLite file at `path` holds, read through a connection of its own.
async fn expenses_in(path: &std::path::Path) -> laravel::Result<i64> {
    let name = format!("backup_{}", laravel::str::random(8).to_lowercase());
    db::manager().add_connection(
        &name,
        ConnectionConfig::new(format!("sqlite://{}?mode=ro", path.display())),
    );

    Ok(db::query!(db::connection(&name)?, "SELECT COUNT(*) FROM expenses")
        .scalar::<i64>()
        .await?
        .unwrap_or(0))
}

#[laravel::test(app = committing)]
async fn a_backup_copies_every_database_and_upload(app: Application) -> laravel::Result<()> {
    app.command("migrate").await.assert_successful();
    let disk = storage::fake("local")?;
    // 01:00 on November 21 in Tripoli.
    app.travel_to("2026-11-20T23:00:00Z".parse::<Timestamp>().unwrap());
    let (tenant, owner) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || Expense::factory().count(3).create()).await?;
    app.post("/settings/company/logo")
        .acting_as(&owner)
        .attach("logo", Attachment::fake_image("logo.png", 240, 80))
        .await
        .assert_redirect();
    app.post("/expenses")
        .acting_as(&owner)
        .form([("title", "Fuel"), ("amount", "10"), ("spent_at", "2026-11-21")])
        .attach("receipt", Attachment::fake_image("receipt.png", 60, 80))
        .await
        .assert_redirect();
    let receipt = in_tenant(&tenant, || {
        Expense::query()
            .filter(Expense::receipt_path.is_not_null())
            .first_or_fail()
    })
    .await?
    .receipt_path
    .unwrap();
    disk.assert_exists(&receipt).await;

    let databases = app.resolve::<TenantDatabases>().await;
    let backup = backups::run(&databases).await?;

    assert_eq!(backup.directory, backups::root().join("2026-11-21"));
    let copy = backup.directory.join(format!("tenants/{}.sqlite", tenant.id));
    assert!(std::fs::read(&copy)?.starts_with(b"SQLite format 3\0"));
    assert_eq!(expenses_in(&copy).await?, 4);
    assert!(std::fs::read(backup.directory.join("central.sqlite"))?.starts_with(b"SQLite format 3\0"));
    assert!(backup.directory.join(format!("files/{}/logo.png", tenant.id)).is_file());
    assert!(backup.files.iter().any(|(path, size)| *path == receipt && *size > 0));

    in_tenant(&tenant, || Expense::query().first_or_fail())
        .await?
        .delete()
        .await?;
    let again = backups::run(&databases).await?;
    assert_eq!(again.directory, backup.directory);
    assert_eq!(
        expenses_in(&copy).await?,
        3,
        "a second run the same day replaces the backup"
    );
    assert_eq!(
        std::fs::read_dir(backups::root())?.count(),
        1,
        "nothing half-done is left behind"
    );

    Ok(())
}

#[laravel::test(app = committing)]
async fn a_tenant_that_cant_be_copied_doesnt_stop_the_others(app: Application) -> laravel::Result<()> {
    app.command("migrate").await.assert_successful();
    let _disk = storage::fake("local")?;
    // 01:00 on November 21 in Tripoli.
    app.travel_to("2026-11-20T23:00:00Z".parse::<Timestamp>().unwrap());
    let broken = create!(Tenant::factory() {
        db_path: "/dev/null/broken.sqlite".to_owned()
    })
    .await?;
    let (tenant, _) = member_of_new_tenant(OWNER).await?;
    in_tenant(&tenant, || Expense::factory().create()).await?;

    let databases = app.resolve::<TenantDatabases>().await;
    let Err(error) = backups::run(&databases).await else {
        panic!("the broken tenant fails the run");
    };

    assert!(error.to_string().contains(&format!("tenant {}", broken.id)), "{error}");
    let directory = backups::root().join("2026-11-21");
    assert!(directory.join("central.sqlite").is_file());
    assert!(!directory.join(format!("tenants/{}.sqlite", broken.id)).exists());
    assert_eq!(
        expenses_in(&directory.join(format!("tenants/{}.sqlite", tenant.id))).await?,
        1
    );

    Ok(())
}

#[laravel::test(app = committing)]
async fn backups_run_prints_the_folder_and_sizes(app: Application) -> laravel::Result<()> {
    app.command("migrate").await.assert_successful();
    let _disk = storage::fake("local")?;
    member_of_new_tenant(OWNER).await?;

    app.command("backups:run")
        .await
        .assert_successful()
        .assert_error_output_contains(&backups::root().display().to_string())
        .assert_output_contains("central.sqlite")
        .assert_output_contains("tenants/");

    Ok(())
}

#[laravel::test]
async fn pruning_keeps_the_newest_fourteen_days(app: Application) -> laravel::Result<()> {
    // 01:00 on November 21 in Tripoli.
    app.travel_to("2026-11-20T23:00:00Z".parse::<Timestamp>().unwrap());
    let root = backups::root();
    for day in 1..=16 {
        std::fs::create_dir_all(root.join(format!("2026-11-{day:02}/tenants")))?;
    }
    std::fs::create_dir_all(root.join(".2026-11-02.partial"))?;
    std::fs::create_dir_all(root.join(".2026-11-21.partial"))?;

    backups::prune().await?;

    let mut left: Vec<String> = std::fs::read_dir(&root)?
        .map(|entry| entry.map(|entry| entry.file_name().to_string_lossy().into_owned()))
        .collect::<Result<_, _>>()?;
    left.sort();
    let mut expected: Vec<String> = (3..=16).map(|day| format!("2026-11-{day:02}")).collect();
    expected.insert(0, ".2026-11-21.partial".to_owned());
    assert_eq!(expected.len(), KEEP + 1);
    assert_eq!(left, expected);

    Ok(())
}

#[laravel::test]
async fn a_backup_set_aside_by_an_interrupted_rerun_is_put_back(_app: Application) -> laravel::Result<()> {
    let root = backups::root();
    std::fs::create_dir_all(root.join(".2026-11-20.previous"))?;
    std::fs::write(root.join(".2026-11-20.previous/central.sqlite"), "earlier")?;
    std::fs::create_dir_all(root.join(".2026-11-19.previous"))?;
    std::fs::create_dir_all(root.join("2026-11-19"))?;
    std::fs::write(root.join("2026-11-19/central.sqlite"), "rerun")?;

    backups::prune().await?;

    assert_eq!(
        std::fs::read_to_string(root.join("2026-11-20/central.sqlite"))?,
        "earlier"
    );
    assert_eq!(
        std::fs::read_to_string(root.join("2026-11-19/central.sqlite"))?,
        "rerun"
    );
    assert!(!root.join(".2026-11-20.previous").exists());
    assert!(!root.join(".2026-11-19.previous").exists());

    Ok(())
}

#[laravel::test]
async fn backups_are_scheduled_nightly_in_libya(app: Application) -> laravel::Result<()> {
    app.command("schedule:list -v")
        .await
        .assert_successful()
        .assert_output_contains("30 0 * * *");

    Ok(())
}
