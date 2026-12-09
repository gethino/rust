import { Form, Link, router, usePage } from '@inertiajs/react';
import {
    Ban,
    BadgeCheck,
    Banknote,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    FileDown,
    History,
    MoreHorizontal,
    Pencil,
    ReceiptText,
    Undo2,
    UserRound,
} from 'lucide-react';
import {
    type CSSProperties,
    type KeyboardEvent as ReactKeyboardEvent,
    type ReactNode,
    useEffect,
    useRef,
    useState,
} from 'react';

import { confirmAction } from '@/components/ConfirmDialog';
import { InvoiceViewer } from '@/components/InvoiceViewer';
import { ItemCard, ListView, td, th } from '@/components/ListView';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Field,
    IconButton,
    IconLink,
    Input,
    LinkButton,
    Ltr,
    Money,
    MoneyInput,
    WhatsApp,
} from '@/components/ui';
import ActivityToggle from '@/components/ActivityToggle';
import type { ActivityRow } from '@/components/ActivityList';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { isPlaceholderPhone } from '@/lib/phone';
import { decimalInput, formatMoney, formatQuantity, moneyInput } from '@/lib/money';
import type { InvoiceDetail, PaymentMethod, PaymentRow, PdfTemplate } from '@/types';

interface Neighbor {
    id: number;
    number: string;
}

interface Props {
    activity?: ActivityRow[];
    invoice: InvoiceDetail;
    /** The invoices just newer and older in the list's order; null at either end. */
    newer: Neighbor | null;
    older: Neighbor | null;
    /** Null when the member may not view payments. */
    payments: PaymentRow[] | null;
    authors: Authors;
    can: { update: boolean; finalize: boolean; cancel: boolean; record_payment: boolean; reverse_payment: boolean };
    payment_methods: PaymentMethod[];
    today: string;
    pdf_url: string;
    /** Null until the company uploads its own HTML layout. */
    html_url: string | null;
    default_template: PdfTemplate;
    templates: PdfTemplate[];
}

interface Authors {
    created_by: string | null;
    created_at: string;
    edited_by: string | null;
    edited_at: string | null;
}

const interactive = 'input, textarea, select, button, a, [contenteditable=""], [contenteditable="true"], dialog[open]';

/** Left and right arrows, or a horizontal swipe on a touch screen, step to the neighbouring invoices. */
function useNeighbourKeys(left: string | undefined, right: string | undefined) {
    useEffect(() => {
        const go = (url: string | undefined) => url && router.visit(url);
        const typing = (target: EventTarget | null) =>
            target instanceof Element && target.closest(interactive) !== null;

        const key = (event: KeyboardEvent) => {
            if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || typing(event.target)) {
                return;
            }
            if (event.key === 'ArrowLeft') {
                go(left);
            } else if (event.key === 'ArrowRight') {
                go(right);
            }
        };

        let start: { x: number; y: number } | null = null;
        const scrolls = (target: EventTarget | null) => {
            for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
                if (node.scrollWidth > node.clientWidth && getComputedStyle(node).overflowX !== 'visible') {
                    return true;
                }
            }

            return false;
        };
        const touchStart = (event: TouchEvent) => {
            const touch = event.touches[0];
            start =
                event.touches.length === 1 && !typing(event.target) && !scrolls(event.target)
                    ? { x: touch.clientX, y: touch.clientY }
                    : null;
        };
        const touchEnd = (event: TouchEvent) => {
            const touch = event.changedTouches[0];
            if (!start) {
                return;
            }
            const dx = touch.clientX - start.x;
            const dy = touch.clientY - start.y;
            start = null;
            if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) {
                go(dx > 0 ? left : right);
            }
        };

        document.addEventListener('keydown', key);
        document.addEventListener('touchstart', touchStart, { passive: true });
        document.addEventListener('touchend', touchEnd, { passive: true });

        return () => {
            document.removeEventListener('keydown', key);
            document.removeEventListener('touchstart', touchStart);
            document.removeEventListener('touchend', touchEnd);
        };
    }, [left, right]);
}

export default function InvoiceShow({
    activity,
    authors,
    invoice,
    newer,
    older,
    payments,
    can,
    payment_methods,
    today,
    pdf_url,
    html_url,
    default_template,
    templates,
}: Props) {
    const { t, dir } = useLocale();
    const number = invoice.invoice_number ?? invoice.proforma_number;
    const Newer = dir === 'rtl' ? ChevronRight : ChevronLeft;
    const Older = dir === 'rtl' ? ChevronLeft : ChevronRight;
    const post = (url: string) => router.post(url, {}, { preserveScroll: true });
    const newerUrl = newer ? `/invoices/${newer.id}` : undefined;
    const olderUrl = older ? `/invoices/${older.id}` : undefined;
    // The arrows point at the chevrons on screen: left is newer in English, older in Arabic.
    useNeighbourKeys(dir === 'rtl' ? olderUrl : newerUrl, dir === 'rtl' ? newerUrl : olderUrl);

    return (
        <AppLayout
            title={number}
            subtitle={invoice.customer.name}
            parent={{ label: t('invoices.title'), href: '/invoices' }}
            icon={ReceiptText}
            actions={
                <>
                    <span className="flex items-center">
                        {newer ? (
                            <IconLink
                                href={`/invoices/${newer.id}`}
                                icon={Newer}
                                label={`${t('invoices.newer')} ${newer.number}`}
                            />
                        ) : (
                            <IconButton icon={Newer} label={t('invoices.newer')} disabled className="opacity-40" />
                        )}
                        {older ? (
                            <IconLink
                                href={`/invoices/${older.id}`}
                                icon={Older}
                                label={`${t('invoices.older')} ${older.number}`}
                            />
                        ) : (
                            <IconButton icon={Older} label={t('invoices.older')} disabled className="opacity-40" />
                        )}
                    </span>
                    <PdfButton
                        url={pdf_url}
                        htmlUrl={html_url}
                        templates={templates}
                        defaultTemplate={default_template}
                    />
                    {can.update && (
                        <LinkButton href={`/invoices/${invoice.id}/edit`} variant="secondary" icon={Pencil}>
                            {t('app.edit')}
                        </LinkButton>
                    )}
                    {can.finalize && (
                        <Button
                            type="button"
                            icon={BadgeCheck}
                            onClick={() =>
                                confirmAction(
                                    t('invoices.finalize_confirm', { number }),
                                    () => post(`/invoices/${invoice.id}/finalization`),
                                    { confirmLabel: t('invoices.finalize') },
                                )
                            }
                        >
                            {t('invoices.finalize')}
                        </Button>
                    )}
                    {can.cancel && (
                        <Button
                            type="button"
                            variant="danger"
                            icon={Ban}
                            onClick={() =>
                                confirmAction(
                                    t('invoices.cancel_confirm', { number }),
                                    () => post(`/invoices/${invoice.id}/cancellation`),
                                    { confirmLabel: t('invoices.cancel'), danger: true },
                                )
                            }
                        >
                            {t('invoices.cancel')}
                        </Button>
                    )}
                </>
            }
        >
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
                <div className="grid content-start gap-4 sm:gap-6 lg:col-span-2">
                    <Details invoice={invoice} authors={authors} />
                    <Items invoice={invoice} />
                    {payments !== null && invoice.status !== 'proforma' && (
                        <Payments payments={payments} canReverse={can.reverse_payment} />
                    )}
                </div>

                <div className="grid content-start gap-4 sm:gap-6">
                    <Totals invoice={invoice} />
                    {can.record_payment && invoice.balance > 0 && (
                        <RecordPayment invoice={invoice} methods={payment_methods} today={today} />
                    )}
                </div>
            </div>

            <ActivityToggle rows={activity} />
        </AppLayout>
    );
}

/**
 * Opens the invoice in the default template, with a menu to open it once in another one. A company's own HTML layout
 * is the default when it has one.
 */
function PdfButton({
    url,
    htmlUrl,
    templates,
    defaultTemplate,
}: {
    url: string;
    htmlUrl: string | null;
    templates: PdfTemplate[];
    defaultTemplate: PdfTemplate;
}) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const [viewing, setViewing] = useState<string | null>(null);
    const root = useRef<HTMLDivElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);

    useEffect(() => {
        if (!open) {
            return;
        }

        root.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();

        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const escape = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
                toggle.current?.focus();
            }
        };
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);

        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    // Arrow keys, Home and End move between the items, as the menu role promises screen reader users.
    const moveFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
        const items = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
        const current = items.indexOf(document.activeElement as HTMLElement);
        const targets: Partial<Record<string, number>> = {
            ArrowDown: (current + 1) % items.length,
            ArrowUp: (current - 1 + items.length) % items.length,
            Home: 0,
            End: items.length - 1,
        };
        const next = targets[event.key];

        if (next !== undefined) {
            event.preventDefault();
            items[next]?.focus();
        }
    };

    const part = 'inline-flex min-h-11 items-center justify-center gap-2 text-sm font-medium hover:bg-line/60';

    return (
        <div
            ref={root}
            onBlur={(event) => {
                if (!root.current?.contains(event.relatedTarget)) {
                    setOpen(false);
                }
            }}
            className="relative flex rounded-[10px] border border-line bg-canvas text-ink dark:bg-white/[0.07]"
        >
            {htmlUrl ? (
                <button
                    type="button"
                    onClick={() => setViewing(htmlUrl)}
                    className={`${part} flex-1 rounded-s-[10px] px-4`}
                >
                    <FileDown aria-hidden className="size-4 shrink-0" />
                    {t('pdf.open')}
                </button>
            ) : (
                <a href={url} target="_blank" rel="noopener" className={`${part} flex-1 rounded-s-[10px] px-4`}>
                    <FileDown aria-hidden className="size-4 shrink-0" />
                    {t('pdf.open')}
                </a>
            )}
            <InvoiceViewer url={viewing} onClose={() => setViewing(null)} />
            <button
                ref={toggle}
                type="button"
                aria-label={t('pdf.templates')}
                title={t('pdf.templates')}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className={`${part} w-11 shrink-0 rounded-e-[10px] border-s border-line`}
            >
                <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div
                    role="menu"
                    aria-label={t('pdf.templates')}
                    onKeyDown={moveFocus}
                    className="absolute end-0 top-full z-20 mt-2 grid w-64 max-w-[calc(100vw-2rem)] gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-lg"
                >
                    {htmlUrl && (
                        <button
                            type="button"
                            role="menuitem"
                            onClick={() => {
                                setOpen(false);
                                setViewing(htmlUrl);
                            }}
                            className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-start text-sm hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none dark:hover:bg-white/5"
                        >
                            {t('pdf.html')}
                            <Badge tone="success">{t('pdf.default')}</Badge>
                        </button>
                    )}
                    {templates.map((template) => (
                        <a
                            key={template}
                            role="menuitem"
                            href={`${url}?template=${template}`}
                            target="_blank"
                            rel="noopener"
                            onClick={() => setOpen(false)}
                            className="flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 text-sm hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none dark:hover:bg-white/5"
                        >
                            {t(`pdf.template.${template}`)}
                            {!htmlUrl && template === defaultTemplate && (
                                <Badge tone="success">{t('pdf.default')}</Badge>
                            )}
                        </a>
                    ))}
                </div>
            )}
        </div>
    );
}

/** A torn-paper zigzag along the bottom edge. */
const receiptEdge: CSSProperties = {
    mask: 'conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 100% repeat-x',
    WebkitMask:
        'conic-gradient(from -45deg at bottom, #0000, #000 1deg 89deg, #0000 90deg) bottom / 14px 100% repeat-x',
};

const statusTone = {
    proforma: 'bg-info-text',
    final: 'bg-warning-text',
    paid: 'bg-brand-strong',
    cancelled: 'bg-ink/70',
} as const;

function Stamp({ value }: { value: string }) {
    const { locale } = useLocale();

    return (
        <span className="block text-xs font-normal text-muted">
            {new Date(value).toLocaleString(locale === 'ar' ? 'ar-LY-u-nu-latn' : 'en-GB', {
                dateStyle: 'medium',
                timeStyle: 'short',
            })}
        </span>
    );
}

function Details({ invoice, authors }: { invoice: InvoiceDetail; authors: Authors }) {
    const { permissions } = usePage().props;
    const { t } = useLocale();
    const { customer } = invoice;
    const title = customer.company_name ?? customer.name;
    const person = customer.company_name ? customer.name : null;
    const owing = invoice.status === 'final' && invoice.balance > 0;

    return (
        <Card>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start">
                <div className="grid content-start gap-0.5">
                    <p className="text-xs text-muted">{t('invoices.customer')}</p>
                    {permissions.includes('customers.view') ? (
                        <Link
                            href={`/customers/${invoice.customer_id}`}
                            className="inline-flex items-center gap-2 py-1 text-lg font-bold text-brand-text hover:underline"
                        >
                            <UserRound aria-hidden className="size-5 shrink-0" />
                            {title}
                        </Link>
                    ) : (
                        <p className="text-lg font-bold">{title}</p>
                    )}
                    {person && <p className="text-sm">{person}</p>}
                    {!isPlaceholderPhone(customer.phone) && (
                        <p className="text-sm">
                            <WhatsApp phone={customer.phone} tight />
                        </p>
                    )}
                    {customer.address && <p className="text-sm whitespace-pre-line text-muted">{customer.address}</p>}
                </div>

                <div
                    className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-t-xl bg-canvas px-4 pt-3 pb-5 sm:block sm:min-w-52 sm:text-end dark:bg-white/5`}
                    style={receiptEdge}
                >
                    <p className="text-xs text-muted">{t('invoices.total')}</p>
                    <p className="text-xl font-bold">
                        <Money value={invoice.total_amount} compact currencyClassName="text-sm font-semibold" />
                    </p>
                    {owing && (
                        <p className="text-sm font-semibold text-warning-text sm:mt-1">
                            {t('invoices.balance')}: <Money value={invoice.balance} compact />
                        </p>
                    )}
                    <p className="mt-1 sm:mt-2">
                        <span
                            className={`inline-flex items-center rounded-full px-3 py-1 text-sm font-bold text-white ${statusTone[invoice.status]}`}
                        >
                            {t(`invoices.status.${invoice.status}`)}
                        </span>
                    </p>
                </div>
            </div>

            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 border-t border-line pt-3 text-sm sm:grid-cols-4">
                <Fact label={t('invoices.issue_date')}>
                    <Ltr>{invoice.issue_date}</Ltr>
                </Fact>
                {invoice.due_date && invoice.status !== 'paid' && (
                    <Fact label={t('invoices.due_date')}>
                        <Ltr>{invoice.due_date}</Ltr>
                    </Fact>
                )}
                {invoice.invoice_number && (
                    <Fact label={t('invoices.proforma_number')}>
                        <Ltr>{invoice.proforma_number}</Ltr>
                    </Fact>
                )}
                {authors.created_by && (
                    <Fact label={t('invoices.created_by')}>
                        {authors.created_by}
                        <Stamp value={authors.created_at} />
                    </Fact>
                )}
                {authors.edited_by && authors.edited_at && (
                    <Fact label={t('invoices.edited_by')}>
                        {authors.edited_by}
                        <Stamp value={authors.edited_at} />
                    </Fact>
                )}
            </dl>
        </Card>
    );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="font-semibold">{children}</dd>
        </div>
    );
}

function Items({ invoice }: { invoice: InvoiceDetail }) {
    const { t, locale } = useLocale();
    const quantity = (item: InvoiceDetail['items'][number]) => (
        <>
            <Ltr>{formatQuantity(item.quantity)}</Ltr> {locale === 'en' ? item.unit_en : item.unit_ar}
        </>
    );

    return (
        <Card title={t('invoices.items')} flush>
            <ListView
                layout="table"
                table={
                    <table className="w-full text-sm">
                        <thead>
                            <tr>
                                <th className={th}>{t('invoices.description')}</th>
                                <th className={th}>{t('invoices.quantity')}</th>
                                <th className={`${th} text-end`}>{t('invoices.unit_price')}</th>
                                <th className={`${th} text-end`}>{t('invoices.line_total')}</th>
                            </tr>
                        </thead>
                        <tbody>
                            {invoice.items.map((item, index) => (
                                <tr key={item.id}>
                                    <td className={`${td} font-medium`}>
                                        <span className="me-3 inline-block min-w-5 text-xs font-normal text-muted/50 tabular-nums">
                                            {index + 1}
                                        </span>
                                        {item.description}
                                    </td>
                                    <td className={`${td} whitespace-nowrap`}>{quantity(item)}</td>
                                    <td className={`${td} text-end`}>
                                        <Ltr>{formatMoney(item.unit_price)}</Ltr>
                                    </td>
                                    <td className={`${td} text-end font-semibold`}>
                                        <Ltr>{formatMoney(item.line_total)}</Ltr>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                }
                cards={invoice.items.map((item, index) => (
                    <ItemCard key={item.id}>
                        <p className="font-semibold">
                            <span className="me-2 text-xs font-normal text-muted/50 tabular-nums">{index + 1}</span>
                            {item.description}
                        </p>
                        <div className="flex items-end justify-between gap-3 text-sm">
                            <span className="text-muted">
                                {quantity(item)} × <Ltr>{formatMoney(item.unit_price)}</Ltr>
                            </span>
                            <span className="font-semibold">
                                <Ltr>{formatMoney(item.line_total)}</Ltr>
                            </span>
                        </div>
                    </ItemCard>
                ))}
            />
            {invoice.notes && (
                <div className="border-t border-line p-4 text-sm">
                    <p className="mb-1 text-xs text-muted">{t('invoices.notes')}</p>
                    <p className="whitespace-pre-line">{invoice.notes}</p>
                </div>
            )}
        </Card>
    );
}

function Totals({ invoice }: { invoice: InvoiceDetail }) {
    const { t } = useLocale();
    const issued = invoice.status === 'final' || invoice.status === 'paid';

    return (
        <Card>
            <dl className="grid gap-3 text-sm">
                <Line label={t('invoices.subtotal')} amount={invoice.subtotal} />
                {invoice.discount_amount > 0 && (
                    <Line label={t('invoices.discount')} amount={-invoice.discount_amount} />
                )}
                <div className="flex items-center justify-between gap-3 border-t border-line pt-3">
                    <dt className="font-semibold">{t('invoices.total')}</dt>
                    <dd className="text-xl font-bold">
                        <Ltr>{formatMoney(invoice.total_amount, true)}</Ltr>{' '}
                        <span className="text-sm font-semibold">{t('app.currency')}</span>
                    </dd>
                </div>
                {issued && (
                    <>
                        <Line label={t('invoices.paid')} amount={invoice.amount_paid} />
                        {invoice.balance > 0 && (
                            <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-warning-soft px-3 text-warning-text">
                                <dt className="font-semibold">{t('invoices.balance')}</dt>
                                <dd className="text-lg font-bold">
                                    <Ltr>{formatMoney(invoice.balance, true)}</Ltr>
                                </dd>
                            </div>
                        )}
                    </>
                )}
            </dl>
        </Card>
    );
}

function Line({ label, amount }: { label: string; amount: number }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="font-medium">
                <Ltr>{formatMoney(amount, true)}</Ltr>
            </dd>
        </div>
    );
}

function RecordPayment({
    invoice,
    methods,
    today,
}: {
    invoice: InvoiceDetail;
    methods: PaymentMethod[];
    today: string;
}) {
    const { t } = useLocale();

    return (
        <Card title={t('payments.record')} icon={Banknote}>
            {/* Remount after each payment so the amount starts from the new balance. */}
            <Form
                key={invoice.balance}
                action={`/invoices/${invoice.id}/payments`}
                method="post"
                transform={(data) => ({ ...data, amount: decimalInput(String(data.amount ?? '')) })}
                options={{ preserveScroll: true }}
                noValidate
                className="grid gap-4"
            >
                {({ errors, processing }) => (
                    <>
                        <Field label={`${t('payments.amount')} (${t('app.currency')})`} error={errors.amount}>
                            <MoneyInput
                                name="amount"
                                defaultValue={moneyInput(invoice.balance)}
                                onFocus={(event) => event.target.select()}
                                className="min-h-12 text-lg font-semibold tabular-nums"
                                required
                            />
                        </Field>
                        <Field label={t('payments.date')} error={errors.paid_at}>
                            <Input name="paid_at" type="date" dir="ltr" max={today} defaultValue={today} required />
                        </Field>
                        <MethodPicker methods={methods} error={errors.method} />
                        <Field label={t('payments.reference')} error={errors.reference}>
                            <Input name="reference" maxLength={100} />
                        </Field>
                        <Button icon={Check} disabled={processing}>
                            {t('payments.record')}
                        </Button>
                    </>
                )}
            </Form>
        </Card>
    );
}

const everyday: PaymentMethod[] = ['cash', 'card'];

/** Cash and card are one tap away; the other methods sit under a three-dots menu. */
function MethodPicker({ methods, error }: { methods: PaymentMethod[]; error?: string }) {
    const { t } = useLocale();
    const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? 'cash');
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const shown = methods.filter((candidate) => everyday.includes(candidate));
    const hidden = methods.filter((candidate) => !everyday.includes(candidate));
    const other = hidden.includes(method);
    const cell =
        'flex min-h-11 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-center text-sm font-medium';

    useEffect(() => {
        if (!open) {
            return;
        }
        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);

        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    return (
        <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium">{t('payments.method')}</legend>
            <input type="hidden" name="method" value={method} />
            <div
                ref={root}
                className="relative grid grid-cols-3 gap-1 rounded-[10px] border border-line bg-canvas p-0.5 dark:bg-white/5"
            >
                {shown.map((candidate) => (
                    <button
                        key={candidate}
                        type="button"
                        aria-pressed={method === candidate}
                        onClick={() => setMethod(candidate)}
                        className={`${cell} ${method === candidate ? 'bg-surface text-brand-text shadow-sm' : 'text-muted'}`}
                    >
                        {t(`payments.method.${candidate}`)}
                    </button>
                ))}
                {hidden.length > 0 && (
                    <>
                        <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={open}
                            aria-label={t('app.more')}
                            title={t('app.more')}
                            onClick={() => setOpen(!open)}
                            className={`${cell} ${other ? 'bg-surface text-brand-text shadow-sm' : 'text-muted'}`}
                        >
                            {other ? t(`payments.method.${method}`) : <MoreHorizontal aria-hidden className="size-5" />}
                        </button>
                        {open && (
                            <div
                                role="menu"
                                className="absolute end-0 top-full z-20 mt-1 grid min-w-44 gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-lg"
                            >
                                {hidden.map((candidate) => (
                                    <button
                                        key={candidate}
                                        type="button"
                                        role="menuitemradio"
                                        aria-checked={method === candidate}
                                        onClick={() => {
                                            setMethod(candidate);
                                            setOpen(false);
                                        }}
                                        className={`flex min-h-11 items-center rounded-lg px-3 text-start text-sm hover:bg-canvas dark:hover:bg-white/5 ${method === candidate ? 'font-semibold text-brand-text' : ''}`}
                                    >
                                        {t(`payments.method.${candidate}`)}
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
            {error && <FieldMessage message={error} />}
        </fieldset>
    );
}

function FieldMessage({ message }: { message: string }) {
    const { tMessage } = useLocale();

    return <span className="text-sm text-danger-text">{tMessage(message)}</span>;
}

function Payments({ payments, canReverse }: { payments: PaymentRow[]; canReverse: boolean }) {
    const { t } = useLocale();

    return (
        <Card title={t('payments.title')} icon={History}>
            {payments.length === 0 ? (
                <EmptyState icon={Banknote}>{t('payments.empty')}</EmptyState>
            ) : (
                <ul className="-my-1 grid">
                    {payments.map((payment) => (
                        <li
                            key={payment.id}
                            className="flex items-center gap-3 border-b border-line py-2 last:border-b-0"
                        >
                            <div className="min-w-0 flex-1">
                                <p className="flex flex-wrap items-center gap-2">
                                    <span
                                        className={`font-semibold ${payment.reversed_at ? 'text-muted line-through' : ''}`}
                                    >
                                        <Ltr>{formatMoney(payment.amount)}</Ltr>
                                    </span>
                                    {payment.reversed_at && <Badge tone="danger">{t('payments.reversed')}</Badge>}
                                </p>
                                <p className="truncate text-xs text-muted">
                                    <Ltr>{payment.paid_at}</Ltr> · {t(`payments.method.${payment.method}`)}
                                    {payment.reference && (
                                        <>
                                            {' · '}
                                            <Ltr>{payment.reference}</Ltr>
                                        </>
                                    )}
                                </p>
                            </div>
                            {canReverse && !payment.reversed_at && (
                                <IconButton
                                    icon={Undo2}
                                    label={t('payments.reverse')}
                                    className="hover:bg-danger-soft hover:text-danger-text"
                                    onClick={() =>
                                        confirmAction(
                                            t('payments.reverse_confirm', { amount: formatMoney(payment.amount) }),
                                            () =>
                                                router.post(
                                                    `/payments/${payment.id}/reversal`,
                                                    {},
                                                    { preserveScroll: true },
                                                ),
                                            { confirmLabel: t('payments.reverse'), danger: true },
                                        )
                                    }
                                />
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}
