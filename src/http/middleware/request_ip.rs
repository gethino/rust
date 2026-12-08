use laravel::http::{Next, middleware};
use laravel::prelude::*;

/// Make the client's address available to `activity::log`.
#[middleware]
pub async fn record_ip(request: Request, next: Next) -> laravel::Result<Response> {
    laravel::context::add("ip", request.ip().to_string());

    Ok(next.run(request).await)
}
