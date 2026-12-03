use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::{PreventRequestForgery, ValidateSignature};
use laravel::prelude::*;

use crate::http::handlers::{
    company, current_tenant, dashboard, invitation_acceptances, invitations, locale, members, roles, sessions,
};
use crate::http::middleware::resolve_tenant;

pub fn routes(route: &mut Router) {
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/login", sessions::create);
        route.post("/login", sessions::store);
    });

    route
        .get("/invitations/{tenant_invitation}", invitations::show)
        .middleware(ValidateSignature);
    route
        .post(
            "/invitations/{tenant_invitation}/acceptance",
            invitation_acceptances::store,
        )
        .middleware(ValidateSignature);
    route.put("/locale", locale::update);

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", sessions::destroy);
        route.put("/current-tenant", current_tenant::update);

        route.middleware(resolve_tenant).group(|route| {
            route.get("/", dashboard::show);

            route.prefix("/settings").group(|route| {
                route.get("/company", company::edit);
                route.put("/company", company::update);

                route.get("/members", members::index);
                route.put("/members/{tenant_user}", members::update);
                route.delete("/members/{tenant_user}", members::destroy);
                route.post("/invitations", invitations::store);
                route.delete("/invitations/{tenant_invitation}", invitations::destroy);

                route.get("/roles", roles::index);
                route.get("/roles/create", roles::create);
                route.post("/roles", roles::store);
                route.get("/roles/{role}/edit", roles::edit);
                route.put("/roles/{role}", roles::update);
                route.delete("/roles/{role}", roles::destroy);
            });
        });
    });

    route
        .fallback(async || laravel::abort(404))
        .without_middleware::<PreventRequestForgery>();
}
