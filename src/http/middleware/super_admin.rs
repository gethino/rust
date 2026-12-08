use laravel::auth::Authenticated;
use laravel::http::{Next, middleware};
use laravel::prelude::*;

use crate::models::User;

/// Keep platform administration hidden from everyone but super admins.
#[middleware]
pub async fn require_super_admin(user: Authenticated<User>, request: Request, next: Next) -> laravel::Result<Response> {
    laravel::abort_unless(user.is_super_admin, 404)?;
    laravel::context::add("user_id", user.id);

    Ok(next.run(request).await)
}
