# Lessons

Format: `- [kind] [area] lesson — source`. Newest last. Curate per SKILL.md §4.

- [mistake] [docs] Never take server-side examples from inertiajs.com or laravel.com PHP docs; they are Laravel PHP. Use `<docs>/inertia.md` for the Rust side. — inertia-frontend skill
- [practice] [database] The skeleton defaults to PostgreSQL (`database-postgres`, `redis`, `sqs` features; `DB_CONNECTION=postgres`). SQLite needs the `database-sqlite` Cargo feature and `sqlite://path?mode=rwc&journal_mode=wal&synchronous=normal&busy_timeout=5000`; the parent dir must exist. — database.md#sqlite
- [practice] [database] Per-tenant databases: register `tenant_{id}` lazily with `Inject<DatabaseManager>::add_connection(name, ConnectionConfig::new(url))` and run the request inside `db::using_connection(name, fut)`. Don't hand-roll a SqlitePool map. Use `task::spawn`, not raw `tokio::spawn`, so the override is inherited. — database.md#scoped-default-connections, #laziness-and-dynamic-connections
- [practice] [database] Migrations in `database/migrations/` are Rust files loaded by `laravel::db::migrations!` in `src/app.rs`, not `.sql` files. — src/app.rs, migrations.md
- [mistake] [inertia] HandleInertiaRequests::share runs BEFORE route middleware and the handler, so values a route middleware sets (session keys, context) aren't visible there. Wrap request-dependent shared props in inertia::lazy(async move || -> laravel::Result<T> {..}) with a cloned Session. — inertia.md#shared-data
- [mistake] [database] scalar::<T>() fails on SQL NULL (e.g. MAX on an empty table); decode as scalar::<Option<T>>() and flatten. — database.md
- [practice] [tenancy] Tenant DB migrations: don't reach into laravel_database::Migrator (internal, not re-exported). database/tenant_migrations/mod.rs runs them with documented APIs only: db::connection(name)?.schema()/transaction + db::query!, recorded in that DB's migrations table. — user: no workarounds
- [mistake] [http] A #[middleware] fn defines a type with the fn's name, so a module named like the fn clashes on re-export; name the module differently (current_tenant.rs exports resolve_tenant). — src/http/middleware
- [practice] [i18n] No framework i18n: server messages are short keys (rule.message("required"), "too_long::max", Access::deny("last_owner")) that the frontend ar/en dictionary translates. — DECISIONS.md
- [practice] [testing] Array fields validate per element: a bad entry fails as "permissions.0", not "permissions"; assert_invalid(&["permissions.0"]). — tests/roles.rs
- [practice] [testing] Tenant tests: app::testing::member_of_new_tenant(role) runs the real tenants::create action; TENANT_DATABASE_PATH points at a unique temp dir per test app. — src/testing.rs
- [practice] [testing] Signed links in tests: use laravel::url; (not in the test prelude) then url::temporary_signed_route(handler, expires_at, &model). — tests/invitations.rs
- [practice] [i18n] System roles keep fixed English names in the DB (Owner/Accountant/Staff) as identifiers; display through tRole(name) on the frontend (role.<Name> keys) and Role::label(locale) server-side (emails). Never show role.name raw. — src/models/role.rs
- [mistake] [database] A query builder (Model::query()...) picks its connection when it is BUILT, not when awaited. Build it inside db::using_connection; in tests use app::testing::in_tenant(&tenant, || Model::query()...) (closure), never pass a pre-built query. — src/testing.rs
- [practice] [money] Money input: laravel::numeric::Decimal with decimal(0, 3), min_value(0), max_value; convert with support::money::to_dirhams. Frontend shows dirhams via lib/money.ts (integer math, never floats). — src/http/handlers/products.rs
- [practice] [validation] Checks beyond the built-in rules go in a ValidationRule (e.g. support::phone::Phone) used in #[validate(..)], never invalid! in the handler after Valid<T>, or the user sees that error only on a second submit. A field's type mismatch message is set with invalid = "key". — src/support/phone.rs
- [practice] [phones] Normalize Arabic-Indic/Persian digits; bare 9-digit 9[1-5]… is Libyan local; strip trunk 0 after +218. — src/support/phone.rs
- [practice] [frontend] Fields hidden with CSS keep submitting; force their section open when they have errors and use noValidate so hidden invalid inputs can't silently block submit. — resources/js/pages/customers/Form.tsx
