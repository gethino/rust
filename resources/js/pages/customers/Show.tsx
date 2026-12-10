import { Form, usePoll } from '@inertiajs/react';
import {
    CircleCheck,
    Download,
    FileArchive,
    FileDown,
    FileText,
    LoaderCircle,
    type LucideIcon,
    Mail,
    MapPin,
    Pencil,
    Plus,
    ReceiptText,
    UserRound,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { mapUrl } from '@/lib/phone';

import { CustomerDialog } from '@/components/CustomerDialog';
import { InvoiceList, statusTabs } from '@/components/InvoiceList';
import { LayoutSwitch, useListLayout } from '@/components/ListView';
import { Tabs } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import {
    AnchorButton,
    Badge,
    Button,
    Card,
    EmptyState,
    Field,
    LinkButton,
    Ltr,
    Select,
    WhatsApp,
} from '@/components/ui';
import ActivityToggle from '@/components/ActivityToggle';
import type { ActivityRow } from '@/components/ActivityList';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { useUpKey } from '@/lib/up-key';
import { formatMoney } from '@/lib/money';
import type {
    Customer,
    ExportFormat,
    ExportRow,
    InvoiceRow,
    InvoiceStatus,
    Locale,
    Paginator,
    PdfTemplate,
} from '@/types';

interface Props {
    activity?: ActivityRow[];
    customer: Customer;
    /** Null when the member may not view invoices. */
    invoices: Paginator<InvoiceRow> | null;
    filters: { status: 'all' | InvoiceStatus };
    totals: { invoiced: number; paid: number; balance: number } | null;
    can_manage: boolean;
    companies: string[];
    can_create_invoice: boolean;
    can_export: boolean;
    /** The current member's exports for this customer, newest first; null without the export permission. */
    exports: ExportRow[] | null;
    default_template: PdfTemplate;
}

const pdfTemplates: PdfTemplate[] = ['minimal', 'classic', 'receipt'];
const exportFormats: ExportFormat[] = ['zip', 'pdf'];

export default function CustomerShow({
    activity,
    customer,
    invoices,
    filters,
    totals,
    can_manage,
    companies,
    can_create_invoice,
    can_export,
    exports,
    default_template,
}: Props) {
    const { t } = useLocale();
    useUpKey('/customers');
    const [layout, setLayout] = useListLayout();
    const [exporting, setExporting] = useState(false);
    const [editing, setEditing] = useState(false);
    const filterLabel = filters.status === 'all' ? t('invoices.all') : t(`invoices.status.${filters.status}`);

    return (
        <AppLayout
            title={customer.name}
            subtitle={
                customer.kind === 'person_in_company'
                    ? (customer.company_name ?? undefined)
                    : t(`customers.kind.${customer.kind}`)
            }
            parent={{ label: t('customers.title'), href: '/customers' }}
            actions={
                <>
                    {can_manage && (
                        <Button variant="secondary" icon={Pencil} onClick={() => setEditing(true)}>
                            {t('app.edit')}
                        </Button>
                    )}
                    {can_create_invoice && !customer.archived_at && (
                        <LinkButton href={`/invoices/create?customer_id=${customer.id}`} icon={Plus}>
                            {t('invoices.new')}
                        </LinkButton>
                    )}
                </>
            }
        >
            <div className="grid gap-4 sm:gap-6 lg:grid-cols-3">
                <Card
                    title={t('customers.contact')}
                    icon={UserRound}
                    actions={customer.archived_at && <Badge>{t('customers.archived_badge')}</Badge>}
                >
                    <ul className="grid gap-1 text-sm">
                        <li>
                            <WhatsApp phone={customer.phone} />
                        </li>
                        {customer.email && (
                            <li className="flex min-h-11 items-center gap-2">
                                <Mail aria-hidden className="size-4 shrink-0 text-muted" />
                                <a href={`mailto:${customer.email}`} className="hover:underline">
                                    <Ltr>{customer.email}</Ltr>
                                </a>
                            </li>
                        )}
                        {customer.address && (
                            <li className="flex items-start gap-2 py-2">
                                <MapPin aria-hidden className="mt-0.5 size-4 shrink-0 text-muted" />
                                <span className="whitespace-pre-line">{customer.address}</span>
                            </li>
                        )}
                        {customer.location && (
                            <li>
                                <a
                                    href={mapUrl(customer.location)}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-h-11 items-center gap-2 font-medium text-brand-text hover:underline"
                                >
                                    <MapPin aria-hidden className="size-4 shrink-0" />
                                    {t('customers.open_map')}
                                </a>
                            </li>
                        )}
                    </ul>
                </Card>

                {totals && (
                    <div className="grid gap-3 sm:grid-cols-3 sm:gap-4 lg:col-span-2">
                        <Stat
                            icon={ReceiptText}
                            tone="bg-info-soft text-info-text"
                            label={t('customers.invoiced')}
                            amount={totals.invoiced}
                        />
                        <Stat
                            icon={CircleCheck}
                            tone="bg-brand-soft text-brand-text"
                            label={t('customers.paid')}
                            amount={totals.paid}
                        />
                        <Stat
                            icon={Wallet}
                            tone="bg-warning-soft text-warning-text"
                            label={t('customers.balance')}
                            amount={totals.balance}
                        />
                    </div>
                )}
            </div>

            {exports && exports.length > 0 && <Downloads exports={exports} />}

            {invoices && (
                <Card title={t('customers.invoices')} icon={ReceiptText} flush>
                    <div className="flex flex-wrap items-center gap-3 px-4 pb-4">
                        <Tabs
                            primary={3}
                            tabs={statusTabs(`/customers/${customer.id}`, filters.status).map((tab) => ({
                                ...tab,
                                label: tab.status === 'all' ? t('invoices.all') : t(`invoices.status.${tab.status}`),
                            }))}
                        />
                        <LayoutSwitch layout={layout} onChange={setLayout} />
                        {can_export && (
                            <Button
                                type="button"
                                variant="secondary"
                                icon={FileDown}
                                aria-expanded={exporting}
                                aria-controls="invoice-export"
                                disabled={invoices.total === 0}
                                onClick={() => setExporting(!exporting)}
                                className="ms-auto"
                            >
                                {t('exports.export')}
                            </Button>
                        )}
                    </div>

                    {can_export && exporting && (
                        <ExportPanel
                            customerId={customer.id}
                            status={filters.status}
                            scope={t('exports.scope', { filter: filterLabel, count: invoices.total })}
                            defaultTemplate={default_template}
                            onQueued={() => setExporting(false)}
                        />
                    )}

                    {invoices.data.length === 0 ? (
                        <EmptyState
                            icon={ReceiptText}
                            action={
                                can_create_invoice &&
                                !customer.archived_at &&
                                filters.status === 'all' && (
                                    <LinkButton href={`/invoices/create?customer_id=${customer.id}`} icon={Plus}>
                                        {t('invoices.new')}
                                    </LinkButton>
                                )
                            }
                        >
                            {filters.status === 'all' ? t('invoices.empty') : t('app.no_results')}
                        </EmptyState>
                    ) : (
                        <InvoiceList
                            invoices={invoices.data}
                            layout={layout}
                            showStatus={filters.status === 'all'}
                            showCustomer={false}
                        />
                    )}

                    <Pagination page={invoices} />
                </Card>
            )}

            <ActivityToggle rows={activity} />
            <CustomerDialog
                open={editing}
                customer={customer}
                companies={companies}
                onClose={() => setEditing(false)}
            />
        </AppLayout>
    );
}

function Stat({ icon: Icon, tone, label, amount }: { icon: LucideIcon; tone: string; label: string; amount: number }) {
    const { t } = useLocale();

    return (
        <div className="flex items-center gap-4 rounded-2xl border border-line bg-surface p-4 sm:block sm:p-5">
            <span className={`inline-flex size-11 shrink-0 items-center justify-center rounded-xl ${tone}`}>
                <Icon aria-hidden className="size-5" />
            </span>
            <div className="sm:mt-3">
                <p className="text-xl font-bold">
                    <Ltr>{formatMoney(amount, true)}</Ltr>{' '}
                    <span className="text-sm font-semibold">{t('app.currency')}</span>
                </p>
                <p className="text-sm text-muted">{label}</p>
            </div>
        </div>
    );
}

function ExportPanel({
    customerId,
    status,
    scope,
    defaultTemplate,
    onQueued,
}: {
    customerId: number;
    status: string;
    scope: string;
    defaultTemplate: PdfTemplate;
    onQueued: () => void;
}) {
    const { t, tMessage } = useLocale();

    return (
        <Form
            id="invoice-export"
            action={`/customers/${customerId}/exports`}
            method="post"
            options={{ preserveScroll: true }}
            onSuccess={onQueued}
            className="mx-4 mb-4 grid gap-4 rounded-xl border border-line bg-canvas p-4 dark:bg-white/5"
        >
            {({ errors, processing }) => (
                <>
                    <input type="hidden" name="status" value={status} />
                    <div>
                        <h3 className="font-semibold">{t('exports.title')}</h3>
                        <p className="text-sm text-muted">{scope}</p>
                        {errors.status && <p className="mt-1 text-sm text-danger-text">{tMessage(errors.status)}</p>}
                    </div>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <fieldset className="grid gap-1.5">
                            <legend className="mb-1.5 text-[13px] font-medium">{t('exports.format')}</legend>
                            <div className="grid grid-cols-2 gap-1 rounded-[10px] border border-line bg-surface p-0.5 dark:bg-white/5">
                                {exportFormats.map((format, index) => (
                                    <label
                                        key={format}
                                        className="flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-medium text-muted has-checked:bg-brand-soft has-checked:text-brand-text has-focus-visible:outline-2 has-focus-visible:outline-brand"
                                    >
                                        <input
                                            type="radio"
                                            name="format"
                                            value={format}
                                            defaultChecked={index === 0}
                                            className="sr-only"
                                        />
                                        {t(`exports.format.${format}`)}
                                    </label>
                                ))}
                            </div>
                            {errors.format && (
                                <span className="text-sm text-danger-text">{tMessage(errors.format)}</span>
                            )}
                        </fieldset>
                        <Field label={t('exports.template')} error={errors.template}>
                            <Select name="template" defaultValue={defaultTemplate}>
                                {pdfTemplates.map((template) => (
                                    <option key={template} value={template}>
                                        {t(`pdf.template.${template}`)}
                                    </option>
                                ))}
                            </Select>
                        </Field>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Button icon={FileDown} disabled={processing}>
                            {t('exports.start')}
                        </Button>
                        <p className="text-xs text-muted">{t('exports.retention')}</p>
                    </div>
                </>
            )}
        </Form>
    );
}

const exportTones = { pending: 'warning', ready: 'success', failed: 'danger' } as const;

function Downloads({ exports }: { exports: ExportRow[] }) {
    const { t, locale } = useLocale();
    const pending = exports.some((row) => row.status === 'pending');
    const { start, stop } = usePoll(3000, { only: ['exports'] }, { autoStart: false });

    useEffect(() => {
        if (pending) {
            start();
        } else {
            stop();
        }
    }, [pending, start, stop]);

    return (
        <Card title={t('exports.downloads')} icon={Download}>
            <ul className="-my-1 grid">
                {exports.map((row) => {
                    const Icon = row.format === 'zip' ? FileArchive : FileText;

                    return (
                        <li
                            key={row.id}
                            className="flex flex-wrap items-center gap-3 border-b border-line py-2 last:border-b-0"
                        >
                            <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-canvas text-muted dark:bg-white/5">
                                <Icon aria-hidden className="size-5" />
                            </span>
                            <div className="min-w-0 flex-1 basis-52">
                                <p className="flex flex-wrap items-center gap-2 font-semibold">
                                    {t(`exports.format.${row.format}`)}
                                    <Badge tone={exportTones[row.status]}>
                                        {row.status === 'pending' && (
                                            <LoaderCircle aria-hidden className="me-1 size-3 animate-spin" />
                                        )}
                                        {t(`exports.status.${row.status}`)}
                                    </Badge>
                                </p>
                                <p className="truncate text-xs text-muted">
                                    {t('exports.count', { count: row.invoice_count })} ·{' '}
                                    {t(`pdf.template.${row.template}`)} · {formatDateTime(locale, row.created_at)}
                                </p>
                            </div>
                            {row.status === 'ready' &&
                                (row.download_url ? (
                                    <div className="ms-auto flex items-center gap-3">
                                        <span className="text-xs text-muted">
                                            {t('exports.expires', { time: formatDateTime(locale, row.expires_at) })}
                                        </span>
                                        <AnchorButton href={row.download_url} variant="secondary" icon={Download}>
                                            {t('exports.download')}
                                        </AnchorButton>
                                    </div>
                                ) : (
                                    <Badge>{t('exports.expired')}</Badge>
                                ))}
                        </li>
                    );
                })}
            </ul>
        </Card>
    );
}

function formatDateTime(locale: Locale, iso: string) {
    return new Date(iso).toLocaleString(locale === 'ar' ? 'ar-LY' : 'en-GB', {
        dateStyle: 'medium',
        timeStyle: 'short',
    });
}
