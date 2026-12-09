use laravel::inertia::{self, Page, props};

/// The public landing page. Signed-in members never see it: the guest group redirects them to their dashboard.
pub async fn show() -> Page {
    inertia::render("Landing", props! {})
}
