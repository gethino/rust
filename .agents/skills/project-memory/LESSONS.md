# Lessons

Format: `- [kind] [area] lesson — source`. Newest last. Curate per SKILL.md §4.

- [mistake] [docs] Never take server-side examples from inertiajs.com or laravel.com PHP docs; they are Laravel PHP. Use `<docs>/inertia.md` for the Rust side. — inertia-frontend skill
- [practice] [database] The skeleton defaults to PostgreSQL (`database-postgres`, `redis`, `sqs` features; `DB_CONNECTION=postgres`). SQLite needs the `database-sqlite` Cargo feature and `sqlite://path?mode=rwc&journal_mode=wal&synchronous=normal&busy_timeout=5000`; the parent dir must exist. — database.md#sqlite
- [practice] [database] Per-tenant databases: register `tenant_{id}` lazily with `Inject<DatabaseManager>::add_connection(name, ConnectionConfig::new(url))` and run the request inside `db::using_connection(name, fut)`. Don't hand-roll a SqlitePool map. Use `task::spawn`, not raw `tokio::spawn`, so the override is inherited. — database.md#scoped-default-connections, #laziness-and-dynamic-connections
- [practice] [database] Migrations in `database/migrations/` are Rust files loaded by `laravel::db::migrations!` in `src/app.rs`, not `.sql` files. — src/app.rs, migrations.md
