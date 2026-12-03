# Product Decisions

Settled by the user. Don't re-ask; change only when the user says so. When an open question is answered, delete it and record the decision.

## Open questions

- Arabic font for UI + PDFs (Noto Naskh Arabic vs Cairo).
- Phone validation: Libyan `+218` normalization vs free-form.

## Decisions

- [decision] [frontend] React + TypeScript + Inertia v3 (keep skeleton). Not Vue. — user, 2026-12-03
- [decision] [tenancy] Current tenant is stored in the session; switch via tenant switcher. No slug/subdomain routing. — user, 2026-12-03
- [decision] [onboarding] Invite/admin-only. No public registration; tenants created via CLI, members join by invitation. — user, 2026-12-03
- [decision] [i18n] Arabic and English from day one via an ar/en dictionary; `tenants.locale` drives language and `dir`. — user, 2026-12-03
- [decision] [git] Work branch is `staging`. — user, 2026-12-03
