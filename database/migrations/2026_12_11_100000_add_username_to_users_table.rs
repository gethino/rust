use std::collections::HashSet;

use laravel::db::{self, Transaction};

pub async fn migrate(tx: &mut Transaction<'_>) -> laravel::Result<()> {
    tx.schema()
        .alter("users", |table| {
            table.string("username").nullable();
        })
        .await?;

    let users = db::query!("SELECT id, email FROM users ORDER BY id")
        .select()
        .await?;
    let mut taken = HashSet::new();

    for user in users {
        let id: i64 = user.try_get("id")?;
        let email: String = user.try_get("email")?;
        let username = unique_username(&email, id, &taken);

        db::query!("UPDATE users SET username = {username} WHERE id = {id}")
            .update()
            .await?;
        taken.insert(username);
    }

    tx.schema()
        .alter("users", |table| {
            table.string("username").change();
            table.unique(["username"]);
        })
        .await
}

/// The part of the email before the `@`, cleaned to the username rules, with the user's id appended on a clash.
fn unique_username(email: &str, id: i64, taken: &HashSet<String>) -> String {
    let local = email.split('@').next().unwrap_or_default();
    let base: String = local
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .take(56)
        .collect();
    let base = if base.is_empty() { "user".to_string() } else { base };

    if taken.contains(&base) { format!("{base}_{id}") } else { base }
}
