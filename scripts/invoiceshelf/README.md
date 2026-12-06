# InvoiceShelf → TripoliCenter import

Repeatable. Moves one InvoiceShelf company (customers, products, invoices, lines, payments) into an **empty** business.

1. **Export** the JSON (reads the live DB over SSH, writes nothing remotely):
   `scripts/invoiceshelf/export.sh tripolicenter invoiceshelf-3vc6xh-database-1 1 ~/Downloads/tripolicenter-invoiceshelf-db/export`
   (company 1 is "Tripoli Center"; 2 and 3 have no data). A full SQL dump can be taken with
   `mariadb-dump --single-transaction` inside that container (see the dated file in the same Downloads folder).
2. **Create the business** if needed: `laravel tenant:create TripoliCenter tripolicenter <owner-email>`; the owner must
   accept the invitation, because imported invoices are attributed to that user.
3. **Dry run** (writes only `skipped.json` next to the export):
   `cargo run -- import:invoiceshelf tripolicenter <export-dir> <owner-email> --dry-run`
   It must print no `PROBLEM:` lines. Totals: invoices, lines, payments, total, paid.
4. **Back up** `storage/tenants/<id>.sqlite`, empty the business (the command refuses a business that has customers,
   products or invoices), then run the same command without `--dry-run`. The write is one transaction.
5. Compare the business with the source: per status counts and sums (see `tests/import_invoiceshelf.rs` for the rules).

Mapping and decisions
- Money is thousandths of a dinar in both systems: amounts carry over unchanged. Quantities become thousandths.
- Customers: no phone → `+218000000000` (search `0000000` to find them). A contact name that differs from the name makes
  a person-in-company with the old name as the company.
- Invoice numbers: paid/final keep their `INV-000xxx` as invoice number; every invoice gets `PRO-` + the same digits as its
  proforma number, and the same sequence number, so new invoices continue after the highest.
- Status: COMPLETED → paid, SENT → final (paid when the payments cover it), DRAFT → proforma.
- Dates: source times are UTC; from 22:00 UTC the Tripoli date is the next day.
- Line discounts (the app has none per line) move to the invoice discount; line totals stay gross.
- Not imported, listed in `skipped.json`: payments with no invoice and zero-amount payments (14 in the 2026-12-06 run).
- The export refuses to import (PROBLEM) when tax exists, totals/payments don't reconcile, or an id is unknown.
