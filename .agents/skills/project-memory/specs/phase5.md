# Phase 5 — Expenses, Reports & Ops: design spec

Repo: /home/user/rust (Laravel for Rust 0.1.5 + Inertia v3 React/TS + Tailwind v4). Branch `staging`. Phases 1–4 are done
(catalog, invoices, payments, customer hub, Typst PDFs, exports). Read AGENTS.md rules (injected). Load
`.agents/skills/project-memory/SKILL.md` first and follow LESSONS.md / DECISIONS.md (binding). Find every framework API in the
installed docs (`.agents/skills/project-memory/scripts/docs.sh <term>`; docs dir in `target/.laravel-docs-path`; relevant:
filesystem.md, validation.md (file uploads), scheduling.md (timezones, daily_at), console.md, database.md (raw statements),
inertia.md, testing.md). Never guess from Laravel PHP. No workarounds: only documented public APIs. Pre-launch: edit existing
migrations in place (tenant ones in database/tenant_migrations) — no shims. No-nonsense, no-bloat: build exactly this.

## User decisions (also in DECISIONS.md)
- Expense category: free text with suggestions from categories this company already used (same pattern as product categories:
  see src/http/handlers/products.rs `categories` and products/Form.tsx). No settings screen.
- Expense receipt: ONE optional file per expense (photo or PDF), viewable from the expense, included in backups.
- Reports: on-screen pages with a period picker, plus a printable Typst PDF of each report (reuse src/pdf).
- Backups: daily `VACUUM INTO` of central + every tenant DB, plus uploaded files (logos, receipts), at night Libya time
  (~02:30 Africa/Tripoli — check scheduling.md for timezone support; otherwise compute the UTC time and comment why), keep the
  last 14 days, `backups:run` CLI for on-demand.

## Existing permissions (src/models/role.rs)
`expenses.view`, `expenses.manage`, `reports.view_sales`, `reports.view_profit_loss`. Check Role::defaults gives them sensibly
(Owner all; Accountant all; Staff: none of reports/expenses unless already decided — keep current defaults if set).

## 1. Expenses
Tenant table `expenses` (add to the tenant business migration in place): id, title (required, ≤120), category (nullable text,
≤60, trimmed, empty → null), amount (i64 dirhams, > 0), spent_at (date, not in the future — reuse `NotFuture`), notes
(nullable, ≤1000), receipt_path (nullable), created_by_user_id (central user id), timestamps. Index on spent_at.
Model + ExpensePolicy + factory in `src/models/expense.rs`.

Handlers (resource-oriented, tenant group): `expenses::{index, create, store, edit, update, destroy}` — there is no separate
show page; edit doubles as detail. Policy: view → expenses.view; create/update/delete → expenses.manage.
- index: query `?month=YYYY-MM` (default current Libya month; also `all`), `?category=`, `?search=` (title/notes),
  paginated newest spent_at first; props: expenses page, `total` (sum of the filtered set, all pages), `categories` (distinct
  used, for the filter + suggestions), `can_manage`, filters echo.
- store/update: money via the same parsing as invoices (`support::money`; the frontend sends a decimal string like the invoice
  forms — check how invoices/Form posts prices and match it). Multipart when a receipt is attached.
- Receipt: sub-resource `expense_receipts::{show, store, destroy}` at `/expenses/{expense}/receipt` — OR accept the file on
  store/update directly plus `remove_receipt` flag. Choose the one that matches the company_logos pattern and the installed
  docs best and keeps the form one submit (preferred: file in the same multipart store/update; `show` + `destroy` as the
  sub-resource). Allowed: jpg, png, webp, pdf; max 5 MB; images also capped in pixels like logos (reuse MaxPixels).
  Stored privately at `receipts/{tenant_id}/{expense_id}.{ext}`; replacing deletes the old file; deleting the expense deletes
  the file. `show` streams it inline with the right content type (expenses.view), never public.
- Frontend: `pages/expenses/Index.tsx` (ListView table/cards like products/invoices; header card shows the filtered total;
  month picker with prev/next + "all"; category filter; search), `pages/expenses/Form.tsx` (create + edit: title, category
  with suggestions (datalist or the existing Combobox — match product category), amount (decimalInput, Arabic digits),
  date, notes, receipt picker with preview/view/remove; delete button on edit with confirm). Nav: "Expenses" (Wallet icon)
  under a new "Finance" sidebar group with "Reports" (ChartPie), gated by permissions.

## 2. Reports (read-only; tenant group)
Definitions (state them in the UI as one-line hints; amounts in dirhams):
- **Invoiced (accrual income)**: sum of `total_amount` of invoices with status final or paid, by `issue_date` in the period
  (proforma and cancelled excluded).
- **Collected (cash income)**: sum of non-reversed payments by `paid_at` in the period.
- **Expenses**: sum of expenses by `spent_at` in the period.
- **Cash profit** = collected − expenses. **Accrual profit** = invoiced − expenses.

Period: query struct `?period=month|year|custom&month=YYYY-MM&year=YYYY&from=&to=` (lenient: invalid → current month; custom
needs from ≤ to, max 366 days). One shared Period type in Rust (e.g. `src/support/period.rs` or in support::dates) used by
every report and by the PDFs.

Pages (one handler module per report, `show` action; each also has a PDF sub-resource):
1. `/reports` → `reports::index`: a small landing with links to the 4 reports, only those the user may see.
2. `/reports/summary` (reports.view_sales): invoiced, collected, outstanding at period end? — keep it to: invoiced, collected,
   number of invoices finalized; for a year period also a month-by-month table (12 rows: invoiced, collected, expenses only if
   user has view_profit_loss). Reuse the dashboard's monthly query if it fits (refactor the dashboard to share it rather than
   duplicating).
3. `/reports/customers` (reports.view_sales): per-customer breakdown for the period: customer, invoices count, invoiced,
   collected, current balance (all-time outstanding on final invoices) — sorted by invoiced desc; totals row.
4. `/reports/ledger` (reports.view_profit_loss): chronological list of money in (payments: date, invoice number, customer,
   method) and money out (expenses: date, title, category) in the period, with running balance starting from 0 at period start;
   totals in/out/net. Paginate? No — cap at the period (custom max 366 days); if > 2000 rows show the first 2000 with a note.
5. `/reports/profit-loss` (reports.view_profit_loss): side-by-side cash vs accrual: income, expenses (with per-category
   breakdown), profit; for a year also per month.

PDFs: GET `/reports/{report}/pdf?<same period query>` — implement as `report_pdfs::show` or per-report sub-resource, whichever
fits conventions with least code; one Typst template `resources/pdf/report.typ` (A4, uses common.typ helpers: title, company
header with logo, period line, tables, totals, page x of y, RTL/LTR by tenant locale) fed by a generic pre-formatted data shape
(title, period label, summary cards [label,value], tables [{title, columns, rows, totals}]). All labels from the Rust ar/en
label table. Inline `Content-Disposition` like invoice PDFs.

Frontend: `pages/reports/{Index,Summary,Customers,Ledger,ProfitLoss}.tsx` sharing a `PeriodPicker` component (segmented
month/year/custom; month with prev/next; year with prev/next; custom two date inputs) that navigates with Inertia GET and
preserves scroll; stat cards (reuse dashboard Stat style), tables via ListView (cards on phone), "PDF" button opening the PDF
with the current period in a new tab. Numbers `<Ltr>`, tabular-nums, 44px targets, RTL, dark mode, ar+en keys.

Dashboard: replace remaining placeholders with real figures where Phase 5 provides them: this month's expenses and cash
profit cards (only with the matching permissions); keep it lean.

## 3. Ops
- **Tenant migrations runner**: `tenants:migrate` and migration-on-connect already exist (src/console/tenants.rs,
  TenantDatabases). Verify they run forward-only across all `storage/tenants/*.sqlite`; make sure the app runs pending tenant
  migrations at startup the documented way (a boot hook / startup task if the framework provides one — check docs; if
  migrate-on-connect already guarantees it, document that and add nothing). Add a test only if behaviour is missing.
- **Backups**: `actions::backups::{run, prune}` + `backups:run` command + daily schedule. `run` writes
  `storage/app/private/backups/{YYYY-MM-DD}/` (or the documented storage root; never the public disk) containing
  `central.sqlite` (VACUUM INTO via a raw statement on the central connection), `tenants/{id}.sqlite` for every tenant
  (VACUUM INTO on its connection), and a copy of the uploaded-files directories (logos, receipts). Exports are NOT backed up.
  Write into a temp dir and rename when complete so a half-done backup is never kept; a re-run the same day replaces it.
  One tenant failing is reported and the rest continue (like prune_exports), aggregate error at end. `prune` keeps the newest
  14 dated folders. CLI prints the folder and sizes. Tests: run creates the files and each is a valid SQLite DB containing the
  tenant's data (open it with a separate connection or check the header + a row count); prune keeps 14; failing tenant isolated.
  Use a temp storage root in tests (documented storage fake / config).

## Tests (HTTP feature tests + direct action/command tests)
Expenses: CRUD, validation (amount > 0, future date, title required), permission (view vs manage, 403), receipt upload
(image + pdf), wrong type/too big rejected, replace deletes old, destroy deletes file, receipt show only for the tenant with
expenses.view, index filters + total over all pages, categories suggestions distinct.
Reports: each report's figures on a fixed data set covering edge cases: proforma/cancelled excluded from invoiced, reversed
payments excluded, period boundaries (first/last day inclusive; Libya time), year month-by-month, customer balance; permission
gating per report (403) and the landing page listing; PDFs return 200 application/pdf %PDF for each report in ar and en.
Ops: backups and prune as above; scheduler registration (if the docs offer a way to assert it).

## Done = `.agents/skills/project-memory/scripts/check.sh` passes and `npm run check` passes. Record genuinely new lessons with
scripts/record.sh. Do NOT commit or push (orchestrator does).

## Contracts (binding for backend and frontend)

Conventions these follow (already in the app): money is an integer number of **dirhams** (1.000 LYD = 1000) in every
prop, and a decimal **string** typed by the user (sent through `lib/money.ts` `decimalInput`) in every request body; dates
are `YYYY-MM-DD` strings in Libya time; lists are `Paginator<T>` (`resources/js/types/index.ts`) built with
`.paginate(20).await?.appends(&filters)`; forms use the Inertia `<Form>` component like products/Form (multipart is
automatic when a file input has a file; real `PUT`/`DELETE`, no `_method`); server messages are short keys translated by
`lib/i18n.ts` (`error.<key>`, `flash.<key>`; `key:value` for params, e.g. `too_long::max` → `too_long:120`); a missing
permission is a 403 from the policy (Error page), never a prop. `permissions` (shared prop) drives nav and links to
other resources; pages get a `can_*` flag only for actions on their own resource.

### Routes (all inside the `resolve_tenant` group in `src/routes/web.rs`)

| Method | Path | Handler | Permission |
| --- | --- | --- | --- |
| GET | `/expenses` | `expenses::index` | `expenses.view` |
| GET | `/expenses/create` | `expenses::create` | `expenses.manage` |
| POST | `/expenses` | `expenses::store` | `expenses.manage` |
| GET | `/expenses/{expense}/edit` | `expenses::edit` | `expenses.manage` |
| PUT | `/expenses/{expense}` | `expenses::update` | `expenses.manage` |
| DELETE | `/expenses/{expense}` | `expenses::destroy` | `expenses.manage` |
| GET | `/expenses/{expense}/receipt` | `expense_receipts::show` | `expenses.view` |
| GET | `/reports` | `reports::index` | `reports.view_sales` OR `reports.view_profit_loss` |
| GET | `/reports/summary` | `report_summary::show` | `reports.view_sales` |
| GET | `/reports/customers` | `report_customers::show` | `reports.view_sales` |
| GET | `/reports/ledger` | `report_ledger::show` | `reports.view_profit_loss` |
| GET | `/reports/profit-loss` | `report_profit_loss::show` | `reports.view_profit_loss` |
| GET | `/reports/{report}/pdf` | `report_pdfs::show` | the report's permission (above) |

- Receipt removal is the `remove_receipt` field of the expense form (one submit); there is no receipt POST/DELETE route.
- `{report}` is `Params<ReportKind>`: enum `Summary | Customers | Ledger | ProfitLoss`, `#[serde(rename_all = "kebab-case")]`
  → `summary | customers | ledger | profit-loss`; anything else is a 404 (routing.md#restricting-parameter-values).
- Each report module exposes one data builder (`pub async fn build(member: &TenantUser, period: &Period) -> laravel::Result<…Report>`)
  used by its page and by `report_pdfs::show`, so screen and PDF always agree.
- `ExpensePolicy` in `src/models/expense.rs`: `view_any`, `view` → `expenses.view`; `create`, `update`, `delete` → `expenses.manage`.

### Period (`src/support/period.rs`, shared by every report page and PDF)

Query (all optional strings, parsed leniently — never a 422): `period=month|year|custom`, `month=YYYY-MM`, `year=YYYY`,
`from=YYYY-MM-DD`, `to=YYYY-MM-DD`. Resolution: `month` (default) → that month, missing/invalid → current Libya month;
`year` → Jan 1–Dec 31 of `year`, missing/invalid → current Libya year; `custom` → `from`..`to` inclusive when both parse,
`from <= to` and the span is ≤ 366 days, otherwise falls back to the current month (`period: 'month'`). Ranges are
inclusive dates compared on DATE columns (`ge(from) & le(to)`), so first and last day both count.

```ts
export type PeriodKind = 'month' | 'year' | 'custom';
export type ReportKind = 'summary' | 'customers' | 'ledger' | 'profit-loss';

/** The period a report covers, as the server resolved it (the picker reads its state from this). */
export interface Period {
    period: PeriodKind;
    /** `YYYY-MM`: the month shown (for year/custom, the month of `from`). */
    month: string;
    year: number;
    /** Inclusive `YYYY-MM-DD` bounds. */
    from: string;
    to: string;
    /** Preformatted in the tenant locale by Rust (same text the PDF prints): "November 2026" / "نوفمبر 2026", "2026",
     *  "2026-01-05 – 2026-02-10". */
    label: string;
}
```

Frontend helper `periodQuery(p: Period): string` (in `components/PeriodPicker.tsx`) → `period=month&month=2026-11`,
`period=year&year=2026`, or `period=custom&from=…&to=…`. PDF URL = `/reports/${kind}/pdf?${periodQuery(period)}`, opened with
`AnchorButton target="_blank"` (never Inertia). PDF response: `content-type: application/pdf`,
`content-disposition: inline; filename="{report}-{from}_{to}.pdf"` (always ASCII), rendered in the tenant locale.

### Expenses

Types (add to `resources/js/types/index.ts`):

```ts
/** An expense in a list. */
export interface ExpenseRow {
    id: number;
    title: string;
    category: string | null;
    amount: number;
    spent_at: string;
    notes: string | null;
    /** `/expenses/{id}/receipt`, opened in a new tab; null without a receipt. */
    receipt_url: string | null;
}

/** An expense on its edit page. */
export interface ExpenseDetail {
    id: number;
    title: string;
    category: string | null;
    amount: number;
    spent_at: string;
    notes: string | null;
    receipt: { url: string; kind: 'image' | 'pdf' } | null;
}
```

Page `expenses/Index`:

```ts
interface Props {
    expenses: Paginator<ExpenseRow>;
    /** Echo of the resolved query: month is `YYYY-MM` or `'all'`; '' means no filter. */
    filters: { month: string; category: string; q: string };
    /** Sum of every expense matching the filters, across all pages. */
    total: number;
    /** Distinct categories this company used, sorted. */
    categories: string[];
    can_manage: boolean;
}
```

Query `ExpenseFilters` (`#[laravel::query]`, `#[derive(Serialize)]`): `month: String` (`#[default]`; '' or invalid →
current Libya month, echoed resolved; `all` → no date filter), `category: String` (`#[default]`, `max_length(60)`, exact
match), `q: String` (`#[default]`, `max_length(100)`, `title` or `notes` contains). Order `spent_at desc, id desc`.
Prev/next month is computed client-side from `filters.month`.

Page `expenses/Form` (create when `expense` is null):

```ts
interface Props {
    expense: ExpenseDetail | null;
    categories: string[];
    /** Libya date: default and `max` of the date input. */
    today: string;
}
```

Body `ExpenseForm` (`#[laravel::input]`, `#[validate(authenticated)]`), POST `/expenses` or PUT `/expenses/{id}`, sent as
multipart by `<Form>` (urlencoded when no file is picked — both decode the same):

| Field | Rust type | Rules → error key |
| --- | --- | --- |
| `title` | `String` | `required` → `required`; `max_length(120)` → `too_long::max` |
| `category` | `Option<String>` | `max_length(60)` → `too_long::max` (trimmed by the framework; '' → None → NULL) |
| `amount` | `Decimal` | `required` → `required`; `decimal(0, 3)` → `money`; `min_value(0.001)` → `not_positive`; `max_value(1_000_000_000)` → `too_large`; `invalid = "money"`; stored via `money::to_milli` |
| `spent_at` | `Date` | `required` → `required`; `NotFuture` → `future_date`; `invalid = "date"` |
| `notes` | `Option<String>` | `max_length(1000)` → `too_long::max` |
| `receipt` | `Option<UploadedFile>` | `bail`; `mimes("jpg", "png", "webp", "pdf")` → `receipt_type`; `max_kilobytes(5120)` → `receipt_too_big`; `MaxPixels(MAX_RECEIPT_PIXELS = 10000)` → `dimensions:10000` |
| `remove_receipt` | `bool`, `#[serde(default)]` | none; the form sends `remove_receipt=1` (hidden input) only when the user removed the current receipt |

- `MaxPixels` changes to reject with `dimensions:{max}` (logo → `dimensions:2000`) and must pass non-image files (a PDF)
  untouched; `error.dimensions` becomes "The image must be at most :value × :value pixels." (ar likewise).
- A new `receipt` replaces the old one (old file deleted, even if the extension differs) and wins over `remove_receipt`.
  Stored privately via `store_as("receipts/{tenant_id}", "{expense_id}.{ext}")` (`jpeg` → `jpg`); `receipt_path` NULL when none.
- Success: store/update → `flash status = "saved"`, redirect to `expenses::index`; destroy (deletes the file too) →
  `flash status = "expense_deleted"`, redirect to `expenses::index`.
- `expense_receipts::show`: `storage::response(path)` (inline, content type from the file); 404 when the expense has no receipt.

New i18n keys the server emits: `error.receipt_type` ("Choose a JPG, PNG or WebP photo, or a PDF."), `error.receipt_too_big`
("The file must be 5 MB or smaller."), `flash.expense_deleted` ("Expense deleted."); `error.dimensions` gains `:value`.
Reused: `required`, `too_long`, `money`, `not_positive`, `too_large`, `date`, `future_date`, `saved`.

### Reports

Page `reports/Index`: no props. The handler 403s when the member has neither report permission; the page lists the
reports allowed by the shared `permissions` (summary + customers ← `reports.view_sales`; ledger + profit-loss ←
`reports.view_profit_loss`), each with its one-line definition hint.

Every report page receives `period: Period` and no `can_*` flags (a member who can open a report may also download its PDF).
Definitions: invoiced = Σ `total_amount` of invoices with status final|paid by `issue_date`; collected = Σ payments with
`reversed_at IS NULL` by `paid_at`; expenses = Σ expenses by `spent_at`; all within `period.from..=period.to`.

```ts
/** reports/Summary */
interface SummaryProps {
    period: Period;
    invoiced: number;
    collected: number;
    /** Final or paid invoices issued in the period. */
    invoice_count: number;
    /** Null without reports.view_profit_loss. */
    expenses: number | null;
    /** Year periods only: 12 rows, January first. */
    months: { month: string /* YYYY-MM */; invoiced: number; collected: number; expenses: number | null }[] | null;
}

/** reports/Customers — customers with something invoiced or collected in the period, invoiced desc then name. */
interface CustomersProps {
    period: Period;
    rows: CustomerSalesRow[];
    totals: { invoice_count: number; invoiced: number; collected: number; balance: number };
}
interface CustomerSalesRow {
    customer_id: number;
    /** The customer's current name and company (archived customers included). */
    name: string;
    company_name: string | null;
    invoice_count: number;
    invoiced: number;
    collected: number;
    /** All-time outstanding on final invoices (total_amount − amount_paid), not limited to the period. */
    balance: number;
}

/** reports/Ledger — chronological: date asc, then payments before expenses, then id. */
interface LedgerProps {
    period: Period;
    entries: LedgerEntry[];
    /** Over the whole period, even when entries are cut off. */
    totals: { in: number; out: number; net: number };
    /** True when the period has more than 2000 entries and only the first 2000 are listed. */
    truncated: boolean;
}
type LedgerEntry = {
    date: string;
    /** Always positive; `kind` gives the direction. */
    amount: number;
    /** Running balance from 0 at period start, after this entry. */
    balance: number;
} & (
    | { kind: 'in'; payment_id: number; invoice_id: number; invoice_number: string; customer_name: string; method: PaymentMethod }
    | { kind: 'out'; expense_id: number; title: string; category: string | null }
);

/** reports/ProfitLoss — cash = collected − expenses; accrual = invoiced − expenses. */
interface ProfitLossProps {
    period: Period;
    invoiced: number;
    collected: number;
    expenses: number;
    cash_profit: number;
    accrual_profit: number;
    /** Expenses per category, total desc; null category = uncategorized (last). */
    categories: { category: string | null; total: number }[];
    /** Year periods only: 12 rows, January first. */
    months: { month: string; invoiced: number; collected: number; expenses: number; cash_profit: number; accrual_profit: number }[] | null;
}
```

Rust serializes these with `#[derive(Serialize)]` structs of the same field names; `LedgerEntry` is an enum with
`#[serde(tag = "kind", rename_all = "lowercase")]` whose struct variants `In { .. }` / `Out { .. }` each carry `date`,
`amount`, `balance` plus their own fields. The Summary `months` query is shared with the dashboard (one monthly helper, not two).

PDFs: `report_pdfs::show(Params(report): Params<ReportKind>, Query<PeriodQuery>)` authorizes per kind (403), builds the
same data, maps it to the generic Typst shape `{ title, period_label, cards: [[label, value]], tables: [{ title, columns,
rows, totals }] }` with every string preformatted in Rust (labels from the ar/en label table), renders
`resources/pdf/report.typ`. Summary PDF omits expense figures without `reports.view_profit_loss`; ledger PDF notes truncation.

### Dashboard (extra props on `Dashboard`)

```ts
/** This Libya month; null without expenses.view. */
expenses_month: number | null;
/** This Libya month's collected − expenses; null without reports.view_profit_loss. */
cash_profit_month: number | null;
```

### Navigation (`resources/js/layouts/AppLayout.tsx`)

`NavItem.permission` widens to `Permission | Permission[]` (array = any of). New group between Sales and Settings:

```ts
{
    label: 'app.finance',
    items: [
        { href: '/expenses', label: 'app.expenses', icon: Wallet, permission: 'expenses.view' },
        { href: '/reports', label: 'app.reports', icon: ChartPie, permission: ['reports.view_sales', 'reports.view_profit_loss'] },
    ],
}
```

The sidebar filter becomes "no permission, or the member has any listed"; a group with no visible item stays hidden. Role defaults stay as they are: Owner all, Accountant has all four
expense/report permissions, Staff none of them.
