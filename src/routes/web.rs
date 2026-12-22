use laravel::auth::{Authenticate, RedirectIfAuthenticated};
use laravel::http::middleware::{Throttle, ValidateSignature};
use laravel::prelude::*;

use crate::http::handlers::{
    activities, companies, company, company_html_previews, company_invitations, company_logos, company_members,
    current_tenant, customer_archives, customers, dashboard, disabled_companies, expense_activities, expense_receipts,
    expenses, exports, home, impersonations, invitation_acceptances, invitation_resends, invitations, invoice_board,
    invoice_cancellations, invoice_emails, invoice_exports, invoice_finalizations, invoice_html, invoice_items,
    invoice_pdfs, invoice_projects, invoice_receipts, invoices, locale, members, modules, new_passwords,
    password_resets, payment_reversals, payments, pos, pos_sales, products, project_completions, projects,
    register_closures, register_pdfs, registers, report_customers, report_ledger, report_pdfs, report_profit_loss,
    report_summary, report_unpaid, reports, roles, searches, sessions, settings, shared_invoice_pdfs, units,
    user_passwords, user_profiles, waitlist_entries,
};
use crate::http::middleware::{require_super_admin, resolve_linked_tenant, resolve_tenant};

pub fn routes(route: &mut Router) {
    route.middleware(RedirectIfAuthenticated).group(|route| {
        route.get("/", home::show);
        route.get("/login", sessions::create);
        route.post("/login", sessions::store);
        route.get("/forgot-password", password_resets::create);
        route.post("/forgot-password", password_resets::store);
        route.get("/reset-password/{token}", new_passwords::create);
        route.post("/reset-password", new_passwords::store);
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
    route
        .get("/shared/{tenant}/invoices/{invoice}/pdf", shared_invoice_pdfs::show)
        .middleware(ValidateSignature::ignore(["download"]))
        .middleware(resolve_linked_tenant);
    route.put("/locale", locale::update);
    route
        .post("/waitlist", waitlist_entries::store)
        .middleware(Throttle::per_minute(5));

    route.middleware(Authenticate).group(|route| {
        route.post("/logout", sessions::destroy);
        route.put("/current-tenant", current_tenant::update);
        route.delete("/impersonation", impersonations::destroy);
        route.get("/account/password", user_passwords::edit);
        route.put("/account/password", user_passwords::update);
        route.get("/account/profile", user_profiles::edit);
        route.put("/account/profile", user_profiles::update);

        route.middleware(require_super_admin).group(|route| {
            route.get("/admin/activity", activities::platform);
            route.get("/admin/waitlist", waitlist_entries::index);
            route.get("/admin/companies", companies::index);
            route.post("/admin/companies", companies::store);
            route.get("/admin/companies/{tenant}", companies::show);
            route.put("/admin/companies/{tenant}", companies::update);
            route.post("/admin/companies/{tenant}/invitations", company_invitations::store);
            route.post("/admin/companies/{tenant}/members", company_members::store);
            route.post("/admin/companies/{tenant}/disabled", disabled_companies::store);
            route.delete("/admin/companies/{tenant}/disabled", disabled_companies::destroy);
            route.post(
                "/admin/companies/{tenant}/members/{tenant_user}/impersonation",
                impersonations::store,
            );
        });

        route.middleware(resolve_tenant).group(|route| {
            route.get("/dashboard", dashboard::show);

            route.get("/search", searches::index);

            route.get("/customers", customers::index);
            route.post("/customers", customers::store);
            route.get("/customers/{customer}", customers::show);
            route.put("/customers/{customer}", customers::update);
            route.post("/customers/{customer}/archive", customer_archives::store);
            route.delete("/customers/{customer}/archive", customer_archives::destroy);
            route.post("/customers/{customer}/exports", invoice_exports::store);
            route.get("/exports/{export}", exports::show);

            route.get("/products", products::index);
            route.post("/products", products::store);
            route.put("/products/{product}", products::update);

            route.get("/invoices", invoices::index);
            route.get("/invoices/create", invoices::create);
            route.get("/invoices/board", invoice_board::show);
            route.post("/invoices", invoices::store);
            route.get("/invoices/{invoice}", invoices::show);
            route.get("/invoices/{invoice}/edit", invoices::edit);
            route.get("/invoices/{invoice}/pdf", invoice_pdfs::show);
            route.get("/invoices/{invoice}/html", invoice_html::show);
            route.get("/invoices/{invoice}/receipt", invoice_receipts::show);
            route.get("/invoices/{invoice}/items", invoice_items::index);
            route.put("/invoices/{invoice}", invoices::update);
            route.put("/invoices/{invoice}/project", invoice_projects::update);
            route.post("/invoices/{invoice}/finalization", invoice_finalizations::store);
            route.post("/invoices/{invoice}/cancellation", invoice_cancellations::store);
            route.post("/invoices/{invoice}/email", invoice_emails::store);
            route.post("/invoices/{invoice}/payments", payments::store);
            route.post("/payments/{payment}/reversal", payment_reversals::store);

            route.get("/pos", pos::show);
            route.post("/pos/sales", pos_sales::store);

            route.get("/registers", registers::index);
            route.post("/registers", registers::store);
            route.get("/registers/{register}", registers::show);
            route.get("/registers/{register}/pdf", register_pdfs::show);
            route.get("/registers/{register}/closure", register_closures::create);
            route.post("/registers/{register}/closure", register_closures::store);

            route.get("/expenses", expenses::index);
            route.post("/expenses", expenses::store);
            route.put("/expenses/{expense}", expenses::update);
            route.delete("/expenses/{expense}", expenses::destroy);
            route.get("/expenses/{expense}/receipt", expense_receipts::show);
            route.get("/expenses/{expense}/activity", expense_activities::show);

            route.get("/projects", projects::index);
            route.post("/projects", projects::store);
            route.get("/projects/{project}", projects::show);
            route.put("/projects/{project}", projects::update);
            route.delete("/projects/{project}", projects::destroy);
            route.post("/projects/{project}/completion", project_completions::store);
            route.delete("/projects/{project}/completion", project_completions::destroy);

            route.get("/reports", reports::index);
            route.get("/reports/summary", report_summary::show);
            route.get("/reports/customers", report_customers::show);
            route.get("/reports/unpaid", report_unpaid::show);
            route.get("/reports/ledger", report_ledger::show);
            route.get("/reports/profit-loss", report_profit_loss::show);
            route.get("/reports/{report}/pdf", report_pdfs::show);

            route.get("/settings", settings::show);

            route.prefix("/settings").group(|route| {
                route.get("/company", company::edit);
                route.put("/company", company::update);
                route.post("/company/html-preview", company_html_previews::store);
                route.get("/company/logo", company_logos::show);
                route.post("/company/logo", company_logos::store);
                route.delete("/company/logo", company_logos::destroy);
                route.get("/company/brand-logo", company_logos::show_brand);
                route.post("/company/brand-logo", company_logos::store_brand);
                route.delete("/company/brand-logo", company_logos::destroy_brand);

                route.get("/activity", activities::index);
                route.get("/units", units::index);
                route.post("/units", units::store);
                route.put("/units/{unit}", units::update);
                route.delete("/units/{unit}", units::destroy);
                route.get("/members", members::index);
                route.post("/members", members::store);
                route.put("/members/{tenant_user}", members::update);
                route.delete("/members/{tenant_user}", members::destroy);
                route.post("/invitations", invitations::store);
                route.delete("/invitations/{tenant_invitation}", invitations::destroy);
                route.post("/invitations/{tenant_invitation}/resend", invitation_resends::store);

                route.get("/modules", modules::index);
                route.put("/modules", modules::update);

                route.get("/roles", roles::index);
                route.get("/roles/create", roles::create);
                route.post("/roles", roles::store);
                route.get("/roles/{role}/edit", roles::edit);
                route.put("/roles/{role}", roles::update);
                route.delete("/roles/{role}", roles::destroy);
            });
        });
    });

    route.fallback(async || laravel::abort(404));
}
