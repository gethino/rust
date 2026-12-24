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
    FolderKanban,
    Download,
    History,
    Link2,
    Mail,
    Pencil,
    ReceiptText,
    Send,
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

import { toast } from 'sonner';

import { ActionMenu } from '@/components/ActionMenu';
import { confirmAction } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { MethodIcon } from '@/components/MethodPicker';
import { PaymentForm } from '@/components/PaymentForm';
import { InvoiceViewer } from '@/components/InvoiceViewer';
import { ProjectField } from '@/components/ProjectField';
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
    Ltr,
    Money,
    WhatsApp,
} from '@/components/ui';
import ActivityToggle from '@/components/ActivityToggle';
import type { ActivityRow } from '@/components/ActivityList';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { useUpKey } from '@/lib/up-key';
import { isPlaceholderPhone } from '@/lib/phone';
import { formatMoney, formatQuantity } from '@/lib/money';
import type { InvoiceDetail, PaymentMethod, PaymentRow, PdfTemplate, ProjectOption } from '@/types';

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
    can: {
        update: boolean;
        finalize: boolean;
        cancel: boolean;
        record_payment: boolean;
        reverse_payment: boolean;
        assign_project: boolean;
    };
    projects: ProjectOption[];
    payment_methods: PaymentMethod[];
    today: string;
    pdf_url: string;
    /** A signed link to the PDF that opens without signing in, for sending to the customer. */
    share_url: string;
    email_url: string;
    customer_email: string | null;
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
    projects,
    payment_methods,
    today,
    pdf_url,
    share_url,
    email_url,
    customer_email,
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
    useUpKey('/invoices');

    const [emailing, setEmailing] = useState(false);
    const [assigning, setAssigning] = useState(false);
    const project = projects.find((option) => option.id === invoice.project_id);
    const canAssign =
        can.assign_project && (project !== undefined || projects.some((option) => option.status === 'active'));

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
                        shareUrl={share_url}
                        title={number}
                        htmlUrl={html_url}
                        templates={templates}
                        defaultTemplate={default_template}
                    />
                    {can.finalize && (
                        <Button
                            type="button"
                            icon={BadgeCheck}
                            data-tour="finalize.button"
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
                    <ActionMenu
                        tour="finalize.more"
                        items={[
                            {
                                label: t('invoices.email'),
                                icon: Mail,
                                onSelect: () => setEmailing(true),
                            },
                            ...(can.update
                                ? [
                                      {
                                          label: t('app.edit'),
                                          icon: Pencil,
                                          href: `/invoices/${invoice.id}/edit`,
                                      },
                                  ]
                                : []),
                            ...(canAssign
                                ? [
                                      {
                                          label: t('projects.change'),
                                          icon: FolderKanban,
                                          onSelect: () => setAssigning(true),
                                      },
                                  ]
                                : []),
                            ...(can.cancel
                                ? [
                                      {
                                          label: t('invoices.cancel'),
                                          icon: Ban,
                                          danger: true,
                                          onSelect: () =>
                                              confirmAction(
                                                  t('invoices.cancel_confirm', { number }),
                                                  () => post(`/invoices/${invoice.id}/cancellation`),
                                                  { confirmLabel: t('invoices.cancel'), danger: true },
                                              ),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </>
            }
        >
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
                <div className="grid content-start gap-4 sm:gap-6 lg:col-span-2">
                    <Details invoice={invoice} authors={authors} project={project} />
                    <Items invoice={invoice} />
                    {payments !== null && invoice.status !== 'proforma' && (
                        <Payments payments={payments} canReverse={can.reverse_payment} />
                    )}
                </div>

                <div className="grid content-start gap-4 sm:gap-6 lg:self-start lg:sticky lg:top-[calc(5rem+var(--banner-h,0px))]">
                    <Totals invoice={invoice} />
                    {can.record_payment && invoice.balance > 0 && (
                        <RecordPayment invoice={invoice} methods={payment_methods} today={today} />
                    )}
                </div>
            </div>

            <EmailDialog
                url={email_url}
                defaultTo={customer_email ?? ''}
                open={emailing}
                onClose={() => setEmailing(false)}
            />
            <AssignProject invoice={invoice} projects={projects} open={assigning} onClose={() => setAssigning(false)} />
            <ActivityToggle rows={activity} />
        </AppLayout>
    );
}

/** Moves the invoice to another project; it works on paid and cancelled invoices, which can't be edited otherwise. */
function AssignProject({
    invoice,
    projects,
    open,
    onClose,
}: {
    invoice: InvoiceDetail;
    projects: ProjectOption[];
    open: boolean;
    onClose: () => void;
}) {
    const { t } = useLocale();

    return (
        <FormDialog open={open} onClose={onClose} title={t('projects.change')}>
            {(close) => (
                <Form
                    action={`/invoices/${invoice.id}/project`}
                    method="put"
                    options={{ preserveScroll: true }}
                    onSuccess={close}
                    className="grid gap-4"
                >
                    {({ errors, processing }) => (
                        <>
                            <ProjectField
                                name="project_id"
                                projects={projects}
                                current={invoice.project_id}
                                customerId={invoice.customer_id}
                                defaultValue={invoice.project_id}
                                error={errors.project_id}
                            />
                            <div className="flex items-center gap-3">
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                                <Button type="button" variant="ghost" onClick={close}>
                                    {t('app.cancel')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            )}
        </FormDialog>
    );
}

/**
 * Opens the invoice in the default template, with a menu to open it once in another one. A company's own HTML layout
 * is the default when it has one.
 */
function PdfButton({
    url,
    shareUrl,
    title,
    htmlUrl,
    templates,
    defaultTemplate,
}: {
    url: string;
    shareUrl: string;
    title: string;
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
            data-tour="finalize.pdf"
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
                    <a
                        role="menuitem"
                        href={`${url}?download=true`}
                        download
                        onClick={() => setOpen(false)}
                        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-start text-sm hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none dark:hover:bg-white/5"
                    >
                        <Download aria-hidden className="size-4 shrink-0" />
                        {t('pdf.download')}
                    </a>
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                            setOpen(false);
                            void share(shareUrl, title, t);
                        }}
                        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-start text-sm hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none dark:hover:bg-white/5"
                    >
                        <Link2 aria-hidden className="size-4 shrink-0" />
                        {t('pdf.share')}
                    </button>
                    <div role="separator" className="my-1 border-t border-line" />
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

/**
 * Hands the customer link to a phone's share sheet (WhatsApp and the like), and copies it on desktop, where browsers
 * offer a share dialog too but pasting is quicker. The link opens the PDF without signing in and can't be edited to reach another invoice.
 */
async function share(url: string, title: string, t: ReturnType<typeof useLocale>['t']) {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
        try {
            await navigator.share({ title, url });
        } catch {
            // Closing the share sheet rejects; nothing to report.
        }
        return;
    }

    try {
        await navigator.clipboard.writeText(url);
        toast.success(t('pdf.link_copied'));
    } catch {
        toast.error(t('pdf.link_copy_failed'));
    }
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

function Details({ invoice, authors, project }: { invoice: InvoiceDetail; authors: Authors; project?: ProjectOption }) {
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
                {project && (
                    <Fact label={t('projects.project')}>
                        <Link href={`/projects/${project.id}`} className="text-brand-text hover:underline">
                            {project.name}
                        </Link>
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
                                        <Ltr>{formatMoney(item.unit_price, true)}</Ltr>
                                    </td>
                                    <td className={`${td} text-end font-semibold`}>
                                        <Ltr>{formatMoney(item.line_total, true)}</Ltr>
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
                                {quantity(item)} × <Ltr>{formatMoney(item.unit_price, true)}</Ltr>
                            </span>
                            <span className="font-semibold">
                                <Ltr>{formatMoney(item.line_total, true)}</Ltr>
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
            <PaymentForm invoice={invoice} methods={methods} today={today} />
        </Card>
    );
}

function Payments({ payments, canReverse }: { payments: PaymentRow[]; canReverse: boolean }) {
    const { t } = useLocale();

    return (
        <Card title={t('payments.title')} icon={History} tour="payment.history">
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
                                        <Ltr>{formatMoney(payment.amount, true)}</Ltr>
                                    </span>
                                    {payment.reversed_at && <Badge tone="danger">{t('payments.reversed')}</Badge>}
                                </p>
                                <p className="truncate text-xs text-muted">
                                    <Ltr>{payment.paid_at}</Ltr> ·{' '}
                                    <span className="inline-flex items-center gap-1 align-middle">
                                        <MethodIcon method={payment.method} />
                                        {t(`payments.method.${payment.method}`)}
                                    </span>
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
                                            t('payments.reverse_confirm', {
                                                amount: formatMoney(payment.amount, true),
                                            }),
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

function EmailDialog({
    url,
    defaultTo,
    open,
    onClose,
}: {
    url: string;
    defaultTo: string;
    open: boolean;
    onClose: () => void;
}) {
    const { t } = useLocale();

    return (
        <>
            <FormDialog open={open} onClose={onClose} title={t('invoices.email_title')}>
                {(close) => (
                    <Form action={url} method="post" onSuccess={close} className="grid gap-4">
                        {({ errors, processing }) => (
                            <>
                                <Field label={t('invoices.email_to')} error={errors.to}>
                                    <Input
                                        type="email"
                                        name="to"
                                        dir="ltr"
                                        defaultValue={defaultTo}
                                        required
                                        autoFocus
                                    />
                                </Field>
                                <div className="flex justify-end gap-2">
                                    <Button type="button" variant="secondary" onClick={close}>
                                        {t('app.cancel')}
                                    </Button>
                                    <Button icon={Send} disabled={processing}>
                                        {t('invoices.email_send')}
                                    </Button>
                                </div>
                            </>
                        )}
                    </Form>
                )}
            </FormDialog>
        </>
    );
}
