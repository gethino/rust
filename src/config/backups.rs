use laravel::config::Section;

#[derive(Debug, Clone, Section)]
pub struct Backups {
    /// Directory holding one folder per day, relative to `storage/` unless absolute. Never the public disk.
    #[env("BACKUP_PATH", default = "app/private/backups")]
    pub path: String,
}
