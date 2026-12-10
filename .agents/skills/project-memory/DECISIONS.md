# Product Decisions

Settled by the user. Don't re-ask; change only when the user says so. When an open question is answered, delete it and record the decision.

## Open questions

- None.

## Decisions

- [decision] [frontend] React + TypeScript + Inertia v3 (keep skeleton). Not Vue. — user, 2026-12-03
- [decision] [tenancy] Current tenant is stored in the session; switch via tenant switcher. No slug/subdomain routing. — user, 2026-12-03
- [decision] [onboarding] Invite/admin-only. No public registration; tenants created via CLI, members join by invitation. — user, 2026-12-03
- [decision] [i18n] Arabic and English from day one via an ar/en dictionary; `tenants.locale` drives language and `dir`. — user, 2026-12-03
- [decision] [git] Work branch is `staging`. — user, 2026-12-03
- [decision] [fonts] IBM Plex Sans Arabic for both UI and Typst PDFs (bundled, OFL). — user, 2026-12-03
- [decision] [phones] Accept any phone number, but store it WhatsApp-ready in E.164 (+ and digits only): strip spaces/dashes/brackets, 00 → +, a local leading 0 defaults to Libya +218. Show with <bdi dir="ltr">; link via wa.me/<digits without +>. — user, 2026-12-03
- [decision] [engineering] The app has real tenant data. Migrations are forward-only: never edit or rewrite an existing migration, and never run `migrate:fresh` against production. Schema changes are new migrations that backfill existing rows, tested on a database built with the previous schema. After adding a migration file, touch `src/app.rs` because migrations are embedded at build time. — user, 2026-12-10
- [decision] [design] UI follows the Invenza admin template look (green #22B573 primary, white rounded-2xl cards, grouped icon sidebar, page header card), ported into our React components; not its HTML/JS. — user
- [decision] [design] Keep IBM Plex Sans Arabic (not the template's Inter). Dark mode: yes, header toggle remembered per browser. Dashboard: full template layout with placeholder figures until invoices/reports exist. — user
- [decision] [invoicing] Payments only on final invoices (INV-…); a proforma must be finalized first. — user, 2026-12-03
- [decision] [invoicing] Proformas and unpaid final invoices are editable; paid and cancelled are locked. A final invoice's new total can't drop below what's already paid. — user, 2026-12-03
- [decision] [invoicing] Reversing a payment marks it reversed (reversed_at, reversed_by_user_id) and keeps it in history; amount_paid and status are recalculated. — user, 2026-12-03
- [decision] [invoicing] Payment method is a fixed list: cash, bank_transfer, cheque, card, plus an optional reference. — user, 2026-12-03
- [decision] [pdf] Templates: Minimal, Classic Business, Compact Receipt. Settings → Company sets the default; the invoice PDF button uses it, with a menu to download once in another template. — user, 2026-12-04
- [decision] [pdf] Customer-page bulk export of the currently filtered invoices: user picks ZIP (one PDF each) or one merged PDF; runs as a queued job. — user, 2026-12-04
- [decision] [pdf] Bulk exports are delivered via a downloads list in the app (preparing → Download); files are deleted after 24 hours. No email. — user, 2026-12-04
- [decision] [pdf] Company logo upload in Settings → Company (PNG/JPG, max 1 MB) printed atop every template; company name in its place when absent. — user, 2026-12-04
- [decision] [expenses] Expense category is free text with suggestions from categories the company already used (like product categories); no settings screen. — user, 2026-12-04
- [decision] [expenses] An expense may carry one optional receipt file (photo or PDF), viewable from the expense and included in backups. — user, 2026-12-04
- [decision] [reports] Reports are on-screen pages with a period picker, plus a printable Typst PDF of each report. — user, 2026-12-04
- [decision] [ops] Backups: daily `VACUUM INTO` of the central DB and every tenant DB (plus uploaded files), at night Libya time; keep the last 14 days; `backups:run` CLI for on demand. — user, 2026-12-04
- [decision] [framework] Stay on the latest laravel-rust and sync the laravel/rust starter: check upstream every session (scripts/upstream.sh) and sync when behind; upgrade 0.1.5 → 0.2.0 right after the Phase 5 review. — user, 2026-12-05
- [decision] [upstream] laravel-rust 0.2.0 + starter synced to 1f0686d: module-level migrations!(fn migrations = ..); tenant_migrations runner unaffected (no macro); 0.2 behaviour changes (sticky reads, zero-scale Decimal display, JSON key budget, jobs (queue,id) index) don't affect us (SQLite, no replicas, Decimal input-only, pre-launch migrate:fresh). — upgrade 2026-12-05
- [decision] [invoices] Custom invoice layouts are HTML only (Jinja placeholders, stored as tenants.html_template, shown at /invoices/{id}/html, printed from the browser). No .docx and no server-side HTML-to-PDF. — user, 2026-12-06
- [decision] [platform] Super admins are users.is_super_admin; they create companies at /admin/companies (404 for everyone else) or via admin:create. Tenantless super admins land there from /. No global role beyond that. — user, 2026-12-06
- [decision] [platform] Super admins impersonate a company by signing in as its first owner (session key impersonator_id, banner + DELETE /impersonation to stop); disabling a company (tenants.disabled_at) blocks its members with 403 company_disabled and hides it from switchers. — user, 2026-12-06
- [decision] [import] TripoliCenter data comes from InvoiceShelf company 1; customers without a phone get +218000000000; line discounts move to the invoice; orphan/zero payments are skipped into skipped.json. — user, 2026-12-06
- [decision] [storage] Uploads live at files/{tenant_id}/logo.{ext} and files/{tenant_id}/receipts/{expense_id}.{ext}; regenerable exports at exports/{tenant_id}/. Names come from IDs, never client filenames. Backups copy files/. — user, 2026-12-06
- [decision] [deploy] Deploy as one container (server + queue:work + schedule:run via docker/entrypoint.sh), image built on GitHub Actions to ghcr.io, run on Dokploy with /app/storage volume; no MinIO while on SQLite. — user, 2026-12-06
- [decision] [onboarding] Super admins may also create companies with the owner's account directly and add users to a company without an invitation (password typed or generated, shown once). Invitations stay for everyone else; still no public registration. Supersedes 'invitation only'. — user, 2026-12-08
- [decision] [activity] Activity log: one append-only central 'activities' table (tenant_id nullable for platform/sign-in events), written by activity::log after an action commits (failures are logged, never raised). Kept forever. Company owners read it at Settings → Activity (tenant.manage_settings); super admins at /admin/activity. No model hooks. v1 covers money, expenses, roles, members, invitations, company settings, sign-in/password events and super-admin actions; customers/products not yet. — user, 2026-12-08
- [decision] [activity] Activity log stores no IPs. Each invoice/customer/product/expense page has a hidden, toggleable history (optional Inertia prop, fetched on first open, anyone who can view the record sees it); payments appear under their invoice. Sign-in noise (login, login.failed, password.reset_requested) is pruned after 90 days by a daily task; everything else is kept. — user, 2026-12-08
- [decision] [frontend] App messages (flash status, validation error, network error) show as sonner toasts via components/Toasts.tsx in both layouts; secrets (invitation link, generated password) stay inline so they persist. — user, 2026-12-08
- [decision] [pwa] Install prompt is a dismissible inline card (native beforeinstallprompt, iOS Share instruction), 30-day snooze; manifest + icons, no service worker. — user, 2026-12-08
- [decision] [units] Units of measure are per-company rows (tenant units table, editable under Settings → Units), replacing the fixed Scale enum. Products and invoice lines reference unit_id; invoice lines also copy unit_ar/unit_en so renames never rewrite issued invoices; a unit used by a product or line cannot be deleted. — user, 2026-12-08
- [decision] [settings] All company management lives under one Settings area (SettingsLayout with a section list: Company, Units, Members, Roles, Activity). The sidebar has a single Settings entry; /settings redirects to the first section the member may open. Account (profile, password) stays in the user card. — user, 2026-12-08
- [decision] [frontend] Empty states carry a create hook (EmptyState action) only when nothing is searched/filtered and the user can create; units are an inline-editable table with column headers, not per-row labels. — user, 2026-12-08
- [decision] [branding] Two logos: the company logo (brand_logo_path, shown in the app sidebar) and the invoice logo (logo_path, printed on PDFs/HTML invoices); each is optional and independent. — user, 2026-12-08
- [decision] [frontend] Settings section strip on phones shows what fits plus a ⋯ more menu (active section always visible); no wrapping or sideways scrolling. — user, 2026-12-08
- [decision] [modules] Modules (POS, invoice Kanban) are two-step: super admin makes a module available to a tenant, then a tenant Owner turns it on or off. Each module has its own permissions. — user, 2026-12-09
- [decision] [pos] POS is only another interface over invoices: a sale runs the normal invoice create/finalize/payment actions so accounting data lands in invoices. Walk-in customer is a real customer; payment methods default to cash only and others are enabled deliberately. Printing: minimal template, browser print later. — user, 2026-12-09
- [decision] [admin] The platform admin dashboard (/admin/*) is English only: write its new text as plain English in the page, with no ar/en dictionary keys. — user, 2026-12-09
- [decision] [impersonation] A super admin impersonates a specific member of a company: POST /admin/companies/{tenant}/members/{tenant_user}/impersonation, one button per member on the admin company page. — user, 2026-12-09
- [decision] [product] This is an invoicing app used all day by employees who work on invoices. Every decision, including UI and UX, must make that daily work faster and easier: fewer clicks, defaults that are right most of the time, exceptions tucked away. Do not add over-engineering, extra options, or decorative visuals that do not help someone get invoices done.
- [decision] [landing] The public landing page lives at / (guests only; signed-in members redirect to /dashboard). Arabic is the default, English is a toggle; copy is in pages/landing/copy.ts. Sign-up is a waiting list (name, WhatsApp, optional business) at POST /waitlist, read by super admins at /admin/waitlist. Brand name, prices and testimonials are placeholders until the user supplies real ones. — user
