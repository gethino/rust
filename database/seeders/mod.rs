use laravel::db::seeder;
use laravel::model::create;

use crate::models::User;

#[seeder(default, without_events)]
pub async fn database() -> laravel::Result<()> {
    // User::factory().count(10).create().await?;

    create!(User::factory() {
        name: "Test User",
        username: "test",
        email: "test@example.com",
    })
    .await?;

    create!(User::factory() {
        name: "Super Admin",
        username: "admin",
        email: "admin@example.com",
        password: "password",
        is_super_admin: true,
    })
    .await?;

    Ok(())
}
