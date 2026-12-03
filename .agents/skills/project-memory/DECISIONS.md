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
- [decision] [engineering] Pre-launch app: no backward compatibility or data to preserve. Rewrite incorrect or inefficient parts from the ground up instead of patching; edit existing migrations in place (then migrate:fresh) rather than stacking fixes. — user, 2026-12-03
- [decision] [design] UI follows the Invenza admin template look (green #22B573 primary, white rounded-2xl cards, grouped icon sidebar, page header card), ported into our React components; not its HTML/JS. — user
- [decision] [design] Keep IBM Plex Sans Arabic (not the template's Inter). Dark mode: yes, header toggle remembered per browser. Dashboard: full template layout with placeholder figures until invoices/reports exist. — user
