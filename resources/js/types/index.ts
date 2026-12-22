export type Locale = 'ar' | 'en';

/** A permission key such as `invoices.finalize`; the Rust `Permission` enum is the only list. */
export type Permission = string;

export interface Role {
    id: number;
    tenant_id: number;
    name: string;
    is_system: boolean;
    permissions: Permission[];
}

/** The JSON shape of a Laravel for Rust `Paginator<T>`. */
export interface Paginator<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

export type CustomerKind = 'person' | 'company' | 'person_in_company';

export interface Customer {
    id: number;
    kind: CustomerKind;
    company_name: string | null;
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    location: string | null;
    archived_at: string | null;
}

export type ProductType = 'product' | 'service';

/** A unit of measure a company sells by, named in both languages. */
export interface Unit {
    id: number;
    name_ar: string;
    name_en: string;
}

export interface Product {
    id: number;
    name: string;
    category: string | null;
    product_type: ProductType;
    unit_id: number;
    /** Dirhams: 1.000 LYD = 1000. */
    default_price: number;
    is_active: boolean;
}

export type InvoiceStatus = 'proforma' | 'final' | 'paid' | 'cancelled';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'cheque' | 'card';

/** The customer's details as they were when the invoice was saved or finalized. */
export interface CustomerSnapshot {
    name: string;
    company_name: string | null;
    phone: string;
    address: string | null;
}

/** An invoice in a list. Money is in dirhams; dates are `YYYY-MM-DD`. */
export interface InvoiceRow {
    id: number;
    /** The invoice number once finalized, otherwise the proforma number. */
    number: string;
    proforma_number: string;
    invoice_number: string | null;
    status: InvoiceStatus;
    issue_date: string;
    due_date: string | null;
    customer_name: string;
    total_amount: number;
    amount_paid: number;
}

export interface InvoiceItem {
    id: number;
    product_id: number | null;
    description: string;
    unit_id: number;
    /** The unit's names when the line was written. */
    unit_ar: string;
    unit_en: string;
    /** Thousandths: 1.5 kg = 1500. */
    quantity: number;
    unit_price: number;
    line_total: number;
}

export interface InvoiceDetail {
    id: number;
    proforma_number: string;
    invoice_number: string | null;
    status: InvoiceStatus;
    customer_id: number;
    customer: CustomerSnapshot;
    issue_date: string;
    due_date: string | null;
    discount_amount: number;
    subtotal: number;
    total_amount: number;
    amount_paid: number;
    balance: number;
    notes: string | null;
    project_id: number | null;
    items: InvoiceItem[];
}

export interface PaymentRow {
    id: number;
    amount: number;
    paid_at: string;
    method: PaymentMethod;
    reference: string | null;
    reversed_at: string | null;
}

export type PdfTemplate = 'minimal' | 'classic' | 'receipt';

export type ExportFormat = 'zip' | 'pdf';

export type ExportStatus = 'pending' | 'ready' | 'failed';

/** A bulk PDF export the current member requested; timestamps are ISO 8601. */
export interface ExportRow {
    id: number;
    format: ExportFormat;
    template: PdfTemplate;
    status: ExportStatus;
    invoice_count: number;
    created_at: string;
    expires_at: string;
    /** Set once the file is ready and until it expires. */
    download_url: string | null;
}

/** An expense in a list. */
export interface ExpenseRow {
    id: number;
    title: string;
    category: string | null;
    amount: number;
    spent_at: string;
    notes: string | null;
    project_id: number | null;
    /** `/expenses/{id}/receipt`, opened in a new tab; null without a receipt. */
    receipt: { url: string; kind: 'image' | 'pdf' } | null;
}

export type PeriodKind = 'month' | 'year' | 'custom';

export type ReportKind = 'summary' | 'customers' | 'unpaid' | 'ledger' | 'profit-loss';

/** The period a report covers, as the server resolved it (the picker reads its state from this). */
export interface Period {
    period: PeriodKind;
    /** `YYYY-MM`: the month shown (for year/custom, the month of `from`). */
    month: string;
    year: number;
    /** Inclusive `YYYY-MM-DD` bounds. */
    from: string;
    to: string;
    /** Preformatted in the tenant locale, the same text the PDF prints. */
    label: string;
}

/** A cashier's register: open until `closed_at` is set. Amounts are dirhams. */
export interface RegisterRow {
    id: number;
    cashier: string | null;
    cashier_user_id: number;
    opened_at: string;
    opened_on: string;
    opening_float: number;
    closed_at: string | null;
    expected_cash: number | null;
    counted_cash: number | null;
    difference: number | null;
}

export interface RegisterTotals {
    methods: { method: PaymentMethod; count: number; amount: number }[];
    reversed_count: number;
    reversed_cash: number;
}

export type ProjectStatus = 'active' | 'completed';

/** A project as forms and filters offer it; the list is empty for members who don't see projects. */
export interface ProjectOption {
    id: number;
    name: string;
    status: ProjectStatus;
    customer_id: number | null;
}
