import {
    closestCenter,
    DndContext,
    type DragEndEvent,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
} from '@dnd-kit/core';
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useForm, usePage } from '@inertiajs/react';
import { Check, GripVertical, PackagePlus, Plus, Trash2, TriangleAlert, UserRound } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { Combobox, searchable } from '@/components/Combobox';
import { CustomerDialog } from '@/components/CustomerDialog';
import { ProductDialog } from '@/components/ProductDialog';
import { ProjectField } from '@/components/ProjectField';
import {
    Button,
    Card,
    Field,
    IconButton,
    Input,
    LinkButton,
    Ltr,
    MoneyInput,
    Phone,
    Select,
    Textarea,
} from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { type TranslationKey, useLocale } from '@/lib/i18n';
import { isPlaceholderPhone } from '@/lib/phone';
import { decimalInput, formatMoney, formatQuantity, lineTotal, moneyInput, parseMilli } from '@/lib/money';
import type { InvoiceDetail, ProjectOption, Unit } from '@/types';

interface CustomerOption {
    id: number;
    name: string;
    company_name: string | null;
    phone: string;
}

interface ProductOption {
    id: number;
    name: string;
    category: string | null;
    unit_id: number;
    default_price: number;
}

interface Props {
    invoice: InvoiceDetail | null;
    customers: CustomerOption[];
    products: ProductOption[];
    units: Unit[];
    today: string;
    customer_id: number | null;
    projects: ProjectOption[];
    /** The project the invoice is in, or the one a new invoice was started from. */
    project_id: number | null;
}

/** A line as typed; `key` is client-only and never sent. */
interface Line {
    key: number;
    product_id: number | null;
    description: string;
    unit_id: number;
    quantity: string;
    unit_price: string;
}

const lineFields = ['product_id', 'description', 'unit_id', 'quantity', 'unit_price'] as const;
const formFields = ['customer_id', 'issue_date', 'due_date', 'discount_amount', 'notes', 'project_id', 'items'];

/** A new invoice is kept in this browser as it is typed, so a closed tab or a refresh doesn't lose it. */
const DRAFT_KEY = 'draft:invoice:new';

interface Draft {
    customer_id: number | null;
    issue_date: string;
    due_date: string;
    discount_amount: string;
    notes: string;
    project_id: number | null;
    items: Line[];
}

function readDraft(customers: CustomerOption[], units: Unit[], projects: ProjectOption[]): Draft | null {
    try {
        const draft = JSON.parse(globalThis.localStorage?.getItem(DRAFT_KEY) ?? 'null') as Draft | null;
        if (!draft || !Array.isArray(draft.items)) {
            return null;
        }

        return {
            customer_id: customers.some((option) => option.id === draft.customer_id) ? draft.customer_id : null,
            issue_date: String(draft.issue_date ?? ''),
            due_date: String(draft.due_date ?? ''),
            discount_amount: String(draft.discount_amount ?? ''),
            notes: String(draft.notes ?? ''),
            project_id: projects.some(({ id, status }) => id === draft.project_id && status === 'active')
                ? draft.project_id
                : null,
            items: draft.items.map((line, key) => ({
                key,
                product_id: line.product_id ?? null,
                description: String(line.description ?? ''),
                unit_id: units.some((unit) => unit.id === line.unit_id) ? line.unit_id : (units[0]?.id ?? 0),
                quantity: String(line.quantity ?? ''),
                unit_price: String(line.unit_price ?? ''),
            })),
        };
    } catch {
        return null;
    }
}

export default function InvoiceForm({
    invoice,
    customers,
    products,
    units,
    today,
    customer_id,
    projects,
    project_id,
}: Props) {
    const { t, tMessage, unitName } = useLocale();
    const unitLabel = (id: number) => {
        const unit = units.find((candidate) => candidate.id === id);

        return unit ? unitName(unit) : '';
    };
    const firstUnit = units[0]?.id ?? 0;
    const [draft] = useState(() => (invoice ? null : readDraft(customers, units, projects)));
    const nextKey = useRef(invoice?.items.length ?? draft?.items.length ?? 0);
    const blank = {
        customer_id: invoice?.customer_id ?? customer_id,
        issue_date: invoice?.issue_date ?? today,
        due_date: invoice?.due_date ?? '',
        discount_amount: invoice?.discount_amount ? moneyInput(invoice.discount_amount, true) : '',
        notes: invoice?.notes ?? '',
        project_id,
        items: (invoice?.items ?? []).map((item, index): Line => ({
            key: index,
            product_id: item.product_id,
            description: item.description,
            unit_id: item.unit_id,
            quantity: formatQuantity(item.quantity),
            unit_price: moneyInput(item.unit_price, true),
        })),
    };
    const form = useForm(
        draft
            ? {
                  ...draft,
                  customer_id: customer_id ?? draft.customer_id,
                  project_id: project_id ?? draft.project_id,
              }
            : blank,
    );
    const { data, setData, processing } = form;
    const [restored, setRestored] = useState(draft !== null);
    const { flash, props } = usePage();
    const canAddCustomer = props.permissions.includes('customers.manage');
    // The name a dialog starts with; null while it is closed.
    const [newCustomer, setNewCustomer] = useState<string | null>(null);
    const canAddProduct = props.permissions.includes('products.manage');
    /** `line` is the key of the line that asked for the product; without one it becomes a new line. */
    const [newProduct, setNewProduct] = useState<{ name: string; line?: number } | null>(null);
    const pendingLine = useRef<number | undefined>(undefined);
    const createProduct = (name: string, line?: number) => {
        pendingLine.current = line;
        setNewProduct({ name, line });
    };
    // A customer added from the dialog arrives flashed with the refreshed list; pick it.
    const addedCustomer = flash.customer?.id;
    useEffect(() => {
        if (addedCustomer) {
            setData('customer_id', addedCustomer);
        }
    }, [addedCustomer]);
    const saved = useRef(false);
    const pristine = JSON.stringify(data) === JSON.stringify(blank);

    useEffect(() => {
        if (invoice || saved.current) {
            return;
        }

        if (pristine) {
            globalThis.localStorage?.removeItem(DRAFT_KEY);
        } else {
            globalThis.localStorage?.setItem(DRAFT_KEY, JSON.stringify(data));
        }
    }, [data, pristine, invoice]);

    const discardDraft = () => {
        globalThis.localStorage?.removeItem(DRAFT_KEY);
        form.setData(blank);
        nextKey.current = 0;
        setRestored(false);
    };
    const errors = form.errors as Record<string, string | undefined>;

    const customer = customers.find((option) => option.id === data.customer_id);
    const totals = data.items.map((line) =>
        lineTotal(parseMilli(line.quantity) ?? 0, parseMilli(line.unit_price) ?? 0),
    );
    const subtotal = totals.reduce((sum, amount) => sum + amount, 0n);
    const total = subtotal - BigInt(parseMilli(data.discount_amount) ?? 0);

    const addLine = (line: Omit<Line, 'key'>) => {
        setData('items', [...data.items, { key: nextKey.current++, ...line }]);
    };
    const updateLine = (index: number, changes: Partial<Line>) => {
        setData(
            'items',
            data.items.map((line, at) => (at === index ? { ...line, ...changes } : line)),
        );
    };
    // A product added from the dialog arrives the same way, and goes on the line that asked for it.
    const addedProduct = flash.product?.id;
    useEffect(() => {
        const product = products.find((candidate) => candidate.id === addedProduct);
        if (!product) {
            return;
        }

        const index = data.items.findIndex((line) => line.key === pendingLine.current);
        const chosen = { product_id: product.id, description: product.name, unit_id: product.unit_id };
        const price = moneyInput(product.default_price, true);
        if (index < 0) {
            addLine({ ...chosen, quantity: '1', unit_price: price });
        } else {
            updateLine(index, { ...chosen, unit_price: data.items[index].unit_price.trim() || price });
        }
    }, [addedProduct]);
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
    );
    const position = (key: string | number) => data.items.findIndex((line) => line.key === key) + 1;
    const reorder = ({ active, over }: DragEndEvent) => {
        if (over && active.id !== over.id) {
            const from = data.items.findIndex((line) => line.key === active.id);
            const to = data.items.findIndex((line) => line.key === over.id);
            setData('items', arrayMove(data.items, from, to));
        }
    };
    const removeLine = (index: number) => {
        setData(
            'items',
            data.items.filter((_, at) => at !== index),
        );
    };

    const submit = () => {
        form.transform(({ project_id: project, ...values }) => ({
            ...values,
            // Left out when the field isn't shown, so the server keeps the project the invoice is in.
            ...(projects.length > 0 ? { project_id: project } : {}),
            due_date: values.due_date || null,
            discount_amount: values.discount_amount.trim() ? decimalInput(values.discount_amount) : null,
            notes: values.notes.trim() || null,
            items: values.items.map(({ key: _key, ...line }) => ({
                ...line,
                quantity: decimalInput(line.quantity),
                unit_price: decimalInput(line.unit_price),
            })),
        }));
        if (invoice) {
            form.put(`/invoices/${invoice.id}`, { preserveScroll: true });
        } else {
            form.post('/invoices', {
                preserveScroll: true,
                onSuccess: () => {
                    saved.current = true;
                    globalThis.localStorage?.removeItem(DRAFT_KEY);
                },
            });
        }
    };

    const productOption = (product: ProductOption) => (
        <span className="grid min-w-0 flex-1 gap-0.5">
            <span className="truncate font-medium">{product.name}</span>
            <span className="truncate text-xs text-muted">
                {product.category && `${product.category} · `}
                <Ltr>{formatMoney(product.default_price)}</Ltr> / {unitLabel(product.unit_id)}
            </span>
        </span>
    );

    const unplaced = Object.entries(errors).filter(
        ([key, message]) => message && !formFields.includes(key) && !/^items\.\d+\.\w+$/.test(key),
    );
    const saveButton = (
        <Button icon={Check} disabled={processing} data-tour="invoice-save">
            {t('app.save')}
        </Button>
    );

    return (
        <AppLayout
            title={invoice ? t('invoices.edit') : t('invoices.new')}
            subtitle={invoice ? (invoice.invoice_number ?? invoice.proforma_number) : undefined}
            parent={{ label: t('invoices.title'), href: '/invoices' }}
        >
            <form
                noValidate
                onSubmit={(event) => {
                    event.preventDefault();
                    submit();
                }}
                className="grid gap-4 pb-[calc(5rem+env(safe-area-inset-bottom))] sm:gap-6 md:pb-0"
            >
                {restored && !invoice && (
                    <div
                        role="status"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm"
                    >
                        <p>{t('invoices.draft_restored')}</p>
                        <Button type="button" variant="secondary" onClick={discardDraft}>
                            {t('invoices.draft_discard')}
                        </Button>
                    </div>
                )}

                {form.hasErrors && (
                    <div
                        role="alert"
                        className="flex items-start gap-3 rounded-2xl border border-danger/25 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-text"
                    >
                        <TriangleAlert aria-hidden className="size-5 shrink-0" />
                        <div className="grid gap-1">
                            <p>{t('invoices.fix_errors')}</p>
                            {unplaced.map(([key, message]) => (
                                <p key={key}>{tMessage(message ?? '')}</p>
                            ))}
                        </div>
                    </div>
                )}

                <Card>
                    <div
                        data-tour="invoice-customer"
                        className="grid gap-4 md:items-start md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)]"
                    >
                        <div className="grid gap-1.5">
                            <span className="text-[13px] font-medium">{t('invoices.customer')}</span>
                            <Combobox
                                items={customers}
                                matches={(option, term) =>
                                    searchable(`${option.name} ${option.company_name ?? ''}`).includes(term) ||
                                    option.phone.includes(term.replace(/^0/, ''))
                                }
                                itemKey={(option) => option.id}
                                renderItem={(option) => (
                                    <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                                        <span className="min-w-0">
                                            <span className="block truncate font-medium">{option.name}</span>
                                            {option.company_name && (
                                                <span className="block truncate text-xs text-muted">
                                                    {option.company_name}
                                                </span>
                                            )}
                                        </span>
                                        <span className="text-xs text-muted">
                                            <Phone phone={option.phone} />
                                        </span>
                                    </span>
                                )}
                                onSelect={(option) => setData('customer_id', option.id)}
                                selectedText={customer?.name}
                                nameOf={(option) => option.name}
                                onCreate={canAddCustomer ? setNewCustomer : undefined}
                                icon={UserRound}
                                label={t('invoices.customer')}
                                placeholder={t('invoices.choose_customer')}
                                empty={t('app.no_results')}
                                invalid={Boolean(errors.customer_id)}
                                autoFocus={!invoice && !customer}
                            />
                            {customer && (customer.company_name || !isPlaceholderPhone(customer.phone)) && (
                                <span className="text-xs text-muted">
                                    {customer.company_name}
                                    {customer.company_name && !isPlaceholderPhone(customer.phone) && ' · '}
                                    {!isPlaceholderPhone(customer.phone) && <Phone phone={customer.phone} />}
                                </span>
                            )}
                            <FieldError message={errors.customer_id} />
                            {canAddCustomer && (
                                <button
                                    type="button"
                                    onClick={() => setNewCustomer('')}
                                    className="inline-flex min-h-8 items-center gap-1 justify-self-start text-sm font-medium text-brand-text hover:underline"
                                >
                                    <Plus aria-hidden className="size-4" />
                                    {t('customers.new')}
                                </button>
                            )}
                        </div>
                        <Field label={t('invoices.issue_date')} error={errors.issue_date}>
                            <Input
                                type="date"
                                dir="ltr"
                                value={data.issue_date}
                                onChange={(event) => setData('issue_date', event.target.value)}
                                required
                            />
                        </Field>
                        <Field label={t('invoices.due_date')} error={errors.due_date}>
                            <Input
                                type="date"
                                dir="ltr"
                                min={data.issue_date}
                                value={data.due_date}
                                onChange={(event) => setData('due_date', event.target.value)}
                            />
                        </Field>
                        <ProjectField
                            projects={projects}
                            current={invoice?.project_id ?? null}
                            customerId={data.customer_id}
                            value={data.project_id}
                            onChange={(id) => setData('project_id', id)}
                            error={errors.project_id}
                        />
                    </div>
                </Card>

                <Card title={t('invoices.items')} icon={PackagePlus}>
                    <div data-tour="invoice-items" className="grid gap-4">
                        <Combobox
                            items={products}
                            matches={(product, term) =>
                                searchable(`${product.name} ${product.category ?? ''}`).includes(term)
                            }
                            itemKey={(product) => product.id}
                            renderItem={productOption}
                            onSelect={(product) =>
                                addLine({
                                    product_id: product.id,
                                    description: product.name,
                                    unit_id: product.unit_id,
                                    quantity: '1',
                                    unit_price: moneyInput(product.default_price, true),
                                })
                            }
                            nameOf={(product) => product.name}
                            onCreate={canAddProduct ? createProduct : undefined}
                            extra={(query) => ({
                                label: (
                                    <span className="flex items-center gap-2 font-medium">
                                        <Plus aria-hidden className="size-4 shrink-0" />
                                        {t('invoices.add_custom', { text: query })}
                                    </span>
                                ),
                                select: () =>
                                    addLine({
                                        product_id: null,
                                        description: query,
                                        unit_id: firstUnit,
                                        quantity: '1',
                                        unit_price: '',
                                    }),
                            })}
                            icon={PackagePlus}
                            label={t('invoices.add_product')}
                            placeholder={t('invoices.add_product')}
                            empty={t('invoices.no_products')}
                            invalid={Boolean(errors.items)}
                            autoFocus={Boolean(!invoice && customer)}
                        />
                        <FieldError message={errors.items} />

                        {data.items.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                                {t('invoices.no_lines')}
                            </p>
                        ) : (
                            <div className="grid gap-3 md:gap-0">
                                <div className="hidden gap-3 px-1 pb-2 text-[11px] font-semibold tracking-wide text-muted uppercase md:grid md:grid-cols-[1.75rem_minmax(0,1fr)_7rem_7.5rem_8.5rem_8.5rem_2.75rem]">
                                    <span />
                                    <span>{t('invoices.description')}</span>
                                    <span>{t('invoices.quantity')}</span>
                                    <span>{t('invoices.unit')}</span>
                                    <span>{t('invoices.unit_price')}</span>
                                    <span className="text-end">{t('invoices.line_total')}</span>
                                    <span />
                                </div>
                                <DndContext
                                    sensors={sensors}
                                    collisionDetection={closestCenter}
                                    onDragEnd={reorder}
                                    accessibility={{
                                        screenReaderInstructions: { draggable: t('invoices.reorder_hint') },
                                        announcements: {
                                            onDragStart: () => t('invoices.reorder_picked'),
                                            onDragOver: ({ over }) =>
                                                over
                                                    ? t('invoices.reorder_moved', { position: position(over.id) })
                                                    : undefined,
                                            onDragEnd: ({ over }) =>
                                                over
                                                    ? t('invoices.reorder_dropped', { position: position(over.id) })
                                                    : undefined,
                                            onDragCancel: () => t('invoices.reorder_cancelled'),
                                        },
                                    }}
                                >
                                    <SortableContext
                                        items={data.items.map((line) => line.key)}
                                        strategy={verticalListSortingStrategy}
                                    >
                                        {data.items.map((line, index) => {
                                            const error = (field: (typeof lineFields)[number]) =>
                                                errors[`items.${index}.${field}`];

                                            return (
                                                <SortableRow
                                                    key={line.key}
                                                    id={line.key}
                                                    label={t('invoices.reorder_line')}
                                                    className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] gap-3 relative rounded-xl border border-line bg-surface p-3 pt-9 md:grid-cols-[1.75rem_minmax(0,1fr)_7rem_7.5rem_8.5rem_8.5rem_2.75rem] md:items-start md:rounded-none md:border-x-0 md:border-b-0 md:px-1 md:py-2"
                                                >
                                                    <LineField
                                                        label="invoices.description"
                                                        error={error('description') ?? error('product_id')}
                                                        className="col-span-2 md:col-span-1"
                                                    >
                                                        <Combobox
                                                            compact
                                                            items={products}
                                                            matches={(product, term) =>
                                                                searchable(
                                                                    `${product.name} ${product.category ?? ''}`,
                                                                ).includes(term)
                                                            }
                                                            itemKey={(product) => product.id}
                                                            renderItem={productOption}
                                                            text={line.description}
                                                            onText={(description) =>
                                                                updateLine(index, {
                                                                    description,
                                                                    product_id:
                                                                        products.find(
                                                                            (product) => product.id === line.product_id,
                                                                        )?.name === description
                                                                            ? line.product_id
                                                                            : null,
                                                                })
                                                            }
                                                            onSelect={(product) =>
                                                                updateLine(index, {
                                                                    product_id: product.id,
                                                                    description: product.name,
                                                                    unit_id: product.unit_id,
                                                                    unit_price: line.unit_price.trim()
                                                                        ? line.unit_price
                                                                        : moneyInput(product.default_price, true),
                                                                })
                                                            }
                                                            nameOf={(product) => product.name}
                                                            onCreate={
                                                                canAddProduct
                                                                    ? (name) => createProduct(name, line.key)
                                                                    : undefined
                                                            }
                                                            maxLength={255}
                                                            label={t('invoices.description')}
                                                            placeholder={t('invoices.description')}
                                                            empty={t('invoices.no_products')}
                                                            invalid={Boolean(error('description'))}
                                                        />
                                                    </LineField>
                                                    <LineField label="invoices.quantity" error={error('quantity')}>
                                                        <MoneyInput
                                                            value={line.quantity}
                                                            onChange={(event) =>
                                                                updateLine(index, { quantity: event.target.value })
                                                            }
                                                            onFocus={(event) => event.target.select()}
                                                            aria-invalid={Boolean(error('quantity')) || undefined}
                                                            className="min-h-12 text-lg font-semibold tabular-nums"
                                                        />
                                                    </LineField>
                                                    <LineField
                                                        label="invoices.unit"
                                                        error={error('unit_id')}
                                                        className="col-span-2 md:col-span-1"
                                                    >
                                                        <Select
                                                            value={line.unit_id}
                                                            onChange={(event) =>
                                                                updateLine(index, {
                                                                    unit_id: Number(event.target.value),
                                                                })
                                                            }
                                                            className="min-h-12"
                                                        >
                                                            {units.map((unit) => (
                                                                <option key={unit.id} value={unit.id}>
                                                                    {unitName(unit)}
                                                                </option>
                                                            ))}
                                                        </Select>
                                                    </LineField>
                                                    <LineField label="invoices.unit_price" error={error('unit_price')}>
                                                        <MoneyInput
                                                            placeholder="0"
                                                            value={line.unit_price}
                                                            onChange={(event) =>
                                                                updateLine(index, { unit_price: event.target.value })
                                                            }
                                                            onFocus={(event) => event.target.select()}
                                                            aria-invalid={Boolean(error('unit_price')) || undefined}
                                                            className="min-h-12 tabular-nums"
                                                        />
                                                    </LineField>
                                                    <div className="col-span-2 flex min-h-12 flex-col items-end justify-end md:col-span-1 md:justify-center">
                                                        <span className="text-[13px] font-medium text-muted md:sr-only">
                                                            {t('invoices.line_total')}
                                                        </span>
                                                        <span className="font-semibold">
                                                            <Ltr>{formatMoney(totals[index])}</Ltr>
                                                        </span>
                                                    </div>
                                                    {/* Beside the description on phones, so the card has no row of its own for it. */}
                                                    <div className="col-start-3 row-start-1 self-end md:col-start-auto md:row-start-auto md:self-auto">
                                                        <IconButton
                                                            icon={Trash2}
                                                            label={t('invoices.remove_line')}
                                                            onClick={() => removeLine(index)}
                                                            className="hover:bg-danger-soft hover:text-danger-text"
                                                        />
                                                    </div>
                                                </SortableRow>
                                            );
                                        })}
                                    </SortableContext>
                                </DndContext>
                            </div>
                        )}

                        <Button
                            type="button"
                            variant="secondary"
                            icon={Plus}
                            className="justify-self-start"
                            onClick={() =>
                                addLine({
                                    product_id: null,
                                    description: '',
                                    unit_id: firstUnit,
                                    quantity: '1',
                                    unit_price: '',
                                })
                            }
                        >
                            {t('invoices.add_line')}
                        </Button>
                    </div>
                </Card>

                <div className="grid gap-4 sm:gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
                    <Card>
                        <Field label={t('invoices.notes')} error={errors.notes}>
                            <Textarea
                                value={data.notes}
                                maxLength={2000}
                                onChange={(event) => setData('notes', event.target.value)}
                            />
                        </Field>
                    </Card>

                    <Card>
                        <dl data-tour="invoice-totals" className="grid gap-3 text-sm">
                            <Row label={t('invoices.subtotal')}>
                                <Ltr>{formatMoney(subtotal)}</Ltr>
                            </Row>
                            <Field
                                label={`${t('invoices.discount')} (${t('app.currency')})`}
                                error={errors.discount_amount}
                            >
                                <MoneyInput
                                    placeholder="0"
                                    value={data.discount_amount}
                                    onChange={(event) => setData('discount_amount', event.target.value)}
                                    className="tabular-nums"
                                />
                            </Field>
                            <Row label={t('invoices.total')} strong className="max-md:hidden">
                                <Ltr>{formatMoney(total)}</Ltr> {t('app.currency')}
                            </Row>
                            {invoice && invoice.amount_paid > 0 && (
                                <Row label={t('invoices.paid')}>
                                    <Ltr>{formatMoney(invoice.amount_paid)}</Ltr>
                                </Row>
                            )}
                        </dl>
                        <div className="mt-4 hidden items-center gap-3 md:flex">
                            {saveButton}
                            <LinkButton variant="ghost" href={invoice ? `/invoices/${invoice.id}` : '/invoices'}>
                                {t('app.cancel')}
                            </LinkButton>
                        </div>
                    </Card>
                </div>

                <div className="fixed inset-x-0 bottom-0 z-20 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] backdrop-blur md:hidden">
                    <div className="min-w-0 leading-tight">
                        <p className="text-xs text-muted">{t('invoices.total')}</p>
                        <p className="truncate text-lg font-bold">
                            <Ltr>{formatMoney(total)}</Ltr> <span className="text-sm">{t('app.currency')}</span>
                        </p>
                    </div>
                    {saveButton}
                </div>
            </form>
            <CustomerDialog
                open={newCustomer !== null}
                customer={null}
                name={newCustomer ?? undefined}
                onClose={() => setNewCustomer(null)}
            />
            <ProductDialog
                product={newProduct ? 'new' : null}
                name={newProduct?.name}
                categories={[...new Set(products.flatMap((product) => product.category ?? []))].sort()}
                units={units}
                onClose={() => setNewProduct(null)}
            />
        </AppLayout>
    );
}

function LineField({
    label,
    error,
    className = '',
    children,
}: {
    label: TranslationKey;
    error?: string;
    className?: string;
    children: ReactNode;
}) {
    const { t } = useLocale();

    return (
        <label className={`grid content-start gap-1.5 ${className}`}>
            <span className="text-[13px] font-medium md:sr-only">{t(label)}</span>
            {children}
            <FieldError message={error} />
        </label>
    );
}

function FieldError({ message }: { message?: string }) {
    const { tMessage } = useLocale();

    return message ? <span className="text-sm text-danger-text">{tMessage(message)}</span> : null;
}

function Row({
    label,
    strong = false,
    className = '',
    children,
}: {
    label: string;
    strong?: boolean;
    className?: string;
    children: ReactNode;
}) {
    return (
        <div
            className={`flex items-center justify-between gap-3 ${strong ? 'border-t border-line pt-3 text-base' : ''} ${className}`}
        >
            <dt className={strong ? 'font-semibold' : 'text-muted'}>{label}</dt>
            <dd className={strong ? 'text-lg font-bold' : 'font-medium'}>{children}</dd>
        </div>
    );
}

/** A line card the grip lifts and drops; the grip also takes the keyboard (space, arrows, space). */
function SortableRow({
    id,
    label,
    className,
    children,
}: {
    id: number;
    label: string;
    className: string;
    children: ReactNode;
}) {
    const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
        id,
    });

    return (
        <div
            ref={setNodeRef}
            style={{ transform: CSS.Transform.toString(transform), transition }}
            className={`${className} ${isDragging ? 'relative z-10 shadow-lg' : ''}`}
        >
            <button
                type="button"
                ref={setActivatorNodeRef}
                aria-label={label}
                title={label}
                {...attributes}
                {...listeners}
                className="absolute inset-x-12 top-0 flex h-8 cursor-grab touch-none items-center justify-center rounded-lg text-muted hover:bg-bg hover:text-ink focus-visible:outline-2 focus-visible:outline-brand active:cursor-grabbing md:static md:inset-auto md:h-auto md:min-h-12"
            >
                <GripVertical aria-hidden className="size-4 rotate-90 md:rotate-0" />
            </button>
            {children}
        </div>
    );
}
