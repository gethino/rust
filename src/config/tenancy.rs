use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Tenancy {
    /// Directory holding one SQLite file per tenant, relative to `storage/` unless absolute.
    #[env("TENANT_DATABASE_PATH", default = "tenants")]
    pub database_path: String,
}
