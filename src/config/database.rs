use laravel::config::database::{ConnectionConfig, Database};
use laravel::config::{self, Env};

#[config::section]
fn database(env: &Env) -> Database {
    let mut database = Database::from_env(env);

    database
        .add_connection(
            "central",
            ConnectionConfig::new(
                "sqlite://storage/app/central.sqlite?mode=rwc&journal_mode=wal&synchronous=normal&busy_timeout=5000",
            ),
        )
        .apply_env(env);

    database
}
