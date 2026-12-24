import { Form, Link, router, usePage } from '@inertiajs/react';
import {
    Check,
    ChevronDown,
    Landmark,
    Lock,
    Minus,
    Pencil,
    Plus,
    Printer,
    Search,
    Volume2,
    VolumeX,
    ShoppingCart,
    Trash2,
    UserRound,
} from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';

import { Combobox, searchable } from '@/components/Combobox';
import { CustomerDialog } from '@/components/CustomerDialog';
import { InvoiceViewer } from '@/components/InvoiceViewer';
import { MethodIcon } from '@/components/MethodPicker';
import { PosTabs } from '@/components/PosTabs';
import {
    Button,
    Card,
    EmptyState,
    Field,
    IconButton,
    Input,
    LinkButton,
    Money,
    MoneyInput,
    Phone,
} from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { formatTime } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
import { beep, useSound } from '@/lib/beep';
import { formatQuantity, lineTotal, moneyInput, parseMilli } from '@/lib/money';
import type { PaymentMethod, RegisterRow } from '@/types';

interface Customer {
    id: number;
    name: string;
    company_name: string | null;
    phone: string;
}

interface Product {
    id: number;
    name: string;
    category: string | null;
    unit_id: number;
    default_price: number;
}

interface Props {
    customers: Customer[];
    products: Product[];
    walk_in_id: number;
    payment_methods: PaymentMethod[];
    /** The signed-in cashier's open register; selling needs one. */
    register: RegisterRow | null;
    suggested_float: number;
}

function OpenRegister({ suggestedFloat }: { suggestedFloat: number }) {
    const { t } = useLocale();

    return (
        <Card title={t('registers.open_title')} icon={Landmark} tour="sale.open">
            <Form action="/registers" method="post" className="grid max-w-sm gap-4">
                {({ errors, processing }) => (
                    <>
                        <p className="text-sm text-muted">{t('registers.open_hint')}</p>
                        <Field label={t('registers.float_label')} error={errors.opening_float}>
                            <MoneyInput
                                name="opening_float"
                                autoFocus
                                defaultValue={moneyInput(suggestedFloat, true)}
                            />
                        </Field>
                        <div>
                            <Button icon={Check} disabled={processing}>
                                {t('registers.open_button')}
                            </Button>
                        </div>
                    </>
                )}
            </Form>
        </Card>
    );
}

export default function Pos({ customers, products, walk_in_id, payment_methods, register, suggested_float }: Props) {
    const { t, tMessage, locale } = useLocale();
    const { flash, props } = usePage();
    const errors = props.errors as Record<string, string | undefined>;
    const [search, setSearch] = useState('');
    // Quantities in thousandths, keyed by product id; insertion order is the order on the receipt.
    const [cart, setCart] = useState<Map<number, number>>(new Map());
    // Prices typed at the counter, keyed by product id; a line without one sells at the product's price.
    const [prices, setPrices] = useState<Map<number, string>>(new Map());
    const [customerId, setCustomerId] = useState(walk_in_id);
    const [method, setMethod] = useState<PaymentMethod>(payment_methods[0] ?? 'cash');
    const [processing, setProcessing] = useState(false);
    const [sound, setSound] = useSound();
    const [receipt, setReceipt] = useState<{ url: string; print: boolean } | null>(null);
    const printNext = useRef(false);
    const [editingDetails, setEditingDetails] = useState(false);
    // The name the new-customer dialog starts with; null while it is closed.
    const [newCustomer, setNewCustomer] = useState<string | null>(null);
    const canAddCustomer = props.permissions.includes('customers.manage');
    // A customer added from the dialog arrives flashed with the refreshed list; pick it.
    const addedCustomer = flash.customer?.id;
    useEffect(() => {
        if (addedCustomer) {
            setCustomerId(addedCustomer);
        }
    }, [addedCustomer]);
    const cartCard = useRef<HTMLDivElement>(null);

    const shown = useMemo(() => {
        const terms = searchable(search).split(/\s+/).filter(Boolean);

        return products.filter((product) =>
            terms.every((term) => searchable(`${product.name} ${product.category ?? ''}`).includes(term)),
        );
    }, [products, search]);
    const lines = [...cart].flatMap(([id, quantity]) => {
        const product = products.find((candidate) => candidate.id === id);
        if (!product) return [];

        const typed = prices.get(id);
        const price = typed === undefined ? product.default_price : parseMilli(typed);

        return [
            {
                product,
                quantity,
                typed,
                price,
                total: lineTotal(quantity, price ?? 0),
            },
        ];
    });
    const total = lines.reduce((sum, line) => sum + line.total, 0n);
    const pricesValid = lines.every((line) => line.price !== null);
    const customer = customers.find((candidate) => candidate.id === customerId);

    const change = (id: number, delta: number) =>
        setCart((current) => {
            const next = new Map(current);
            const quantity = (next.get(id) ?? 0) + delta;
            if (quantity > 0) next.set(id, quantity);
            else next.delete(id);

            return next;
        });

    const setPrice = (id: number, typed: string) => setPrices((current) => new Map(current).set(id, typed));

    const charge = (print: boolean) => {
        printNext.current = print;

        router.post(
            '/pos/sales',
            {
                customer_id: customerId,
                method,
                items: lines.map((line) => ({
                    product_id: line.product.id,
                    quantity: moneyInput(line.quantity),
                    unit_price: moneyInput(line.price ?? 0),
                })),
            },
            {
                preserveScroll: true,
                onStart: () => setProcessing(true),
                onFinish: () => setProcessing(false),
                onSuccess: () => {
                    setCart(new Map());
                    setPrices(new Map());
                    setCustomerId(walk_in_id);
                    setMethod(payment_methods[0] ?? 'cash');
                    setEditingDetails(false);
                },
            },
        );
    };

    // Sound and receipt wait for the server to confirm the sale, so a rejected sale neither beeps happily nor prints.
    const saleId = flash.sale?.id;
    useEffect(() => {
        if (!saleId) {
            return;
        }

        beep('success');
        if (printNext.current) {
            printNext.current = false;
            setReceipt({ url: `/invoices/${saleId}/receipt`, print: true });
        }
    }, [saleId]);

    const problem = errors.items ?? errors.method ?? errors.customer_id ?? errors.register;
    useEffect(() => {
        if (problem) {
            beep('error');
        }
    }, [problem]);

    if (!register) {
        return (
            <AppLayout foldSidebar title={t('pos.title')} subtitle={t('pos.subtitle')}>
                <PosTabs />
                <OpenRegister suggestedFloat={suggested_float} />
            </AppLayout>
        );
    }

    return (
        <AppLayout
            foldSidebar
            title={t('pos.title')}
            subtitle={t('pos.subtitle')}
            actions={
                <IconButton
                    icon={sound ? Volume2 : VolumeX}
                    label={sound ? t('pos.sound_off') : t('pos.sound_on')}
                    onClick={() => setSound(!sound)}
                />
            }
        >
            <PosTabs />
            <div
                data-tour="sale.open"
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-surface px-4 py-2.5 text-sm"
            >
                <Link href={`/registers/${register.id}`} className="text-muted hover:text-brand-text">
                    {t('registers.since', { time: formatTime(register.opened_at, locale) })}
                </Link>
                <LinkButton
                    href={`/registers/${register.id}/closure`}
                    variant="secondary"
                    icon={Lock}
                    data-tour="register.close"
                >
                    {t('registers.close_button')}
                </LinkButton>
            </div>

            <InvoiceViewer url={receipt?.url ?? null} autoPrint={receipt?.print} onClose={() => setReceipt(null)} />

            {flash.sale && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3 text-brand-text">
                    <p className="flex items-center gap-2 font-medium">
                        <Check aria-hidden className="size-5" />
                        {t('pos.sold', { number: flash.sale.number })}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <Button
                            type="button"
                            variant="secondary"
                            icon={Printer}
                            onClick={() => setReceipt({ url: `/invoices/${flash.sale?.id}/receipt`, print: false })}
                        >
                            {t('pos.print')}
                        </Button>
                        <LinkButton href={`/invoices/${flash.sale.id}`} variant="secondary">
                            {t('pos.open_invoice')}
                        </LinkButton>
                    </div>
                </div>
            )}

            <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
                <Card tour="sale.products">
                    <div className="grid gap-4">
                        <div className="relative">
                            <Search
                                aria-hidden
                                className="pointer-events-none absolute inset-y-0 start-3 my-auto size-5 text-muted"
                            />
                            <Input
                                type="search"
                                className="ps-10"
                                aria-label={t('pos.search')}
                                placeholder={t('pos.search')}
                                value={search}
                                onChange={(event) => setSearch(event.target.value)}
                            />
                        </div>

                        {products.length === 0 ? (
                            <EmptyState icon={ShoppingCart}>{t('pos.no_products')}</EmptyState>
                        ) : shown.length === 0 ? (
                            <EmptyState icon={Search}>{t('app.no_results')}</EmptyState>
                        ) : (
                            <ul className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-3">
                                {shown.map((product) => (
                                    <li key={product.id}>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                beep('add');
                                                change(product.id, 1000);
                                            }}
                                            className="relative grid h-full min-h-24 w-full grid-cols-[minmax(0,1fr)] content-between gap-2 rounded-xl border border-line bg-canvas p-3 text-start transition-colors hover:border-brand hover:bg-brand-soft"
                                        >
                                            <span
                                                aria-hidden
                                                className="absolute end-2 top-2 inline-flex size-6 items-center justify-center rounded-full bg-brand-soft text-brand-text"
                                            >
                                                <Plus className="size-3.5" />
                                            </span>
                                            <span className="grid gap-0.5 pe-6">
                                                {product.category && (
                                                    <span className="truncate text-[11px] font-medium text-muted">
                                                        {product.category}
                                                    </span>
                                                )}
                                                <span className="line-clamp-3 text-sm leading-snug font-semibold [overflow-wrap:anywhere]">
                                                    {product.name}
                                                </span>
                                            </span>
                                            <span className="text-base font-bold text-brand-text">
                                                <Money value={product.default_price} compact />
                                            </span>
                                        </button>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>
                </Card>

                <div
                    ref={cartCard}
                    data-tour="sale.cart"
                    className="scroll-mt-20 lg:sticky lg:top-[calc(5rem+var(--banner-h,0px))] lg:max-h-[calc(100dvh-6.5rem-var(--banner-h,0px))] lg:overflow-y-auto lg:rounded-2xl"
                >
                    <Card
                        title={t('pos.cart')}
                        icon={ShoppingCart}
                        actions={
                            <button
                                type="button"
                                aria-expanded={editingDetails}
                                aria-label={t('pos.change')}
                                data-tour="sale.details"
                                title={t('pos.change')}
                                onClick={() => setEditingDetails((open) => !open)}
                                className="flex max-w-[60%] items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-canvas hover:text-brand-text focus-visible:outline-2 focus-visible:outline-brand"
                            >
                                <span className="truncate">
                                    {customer?.name} · {t(`payments.method.${method}`)}
                                </span>
                                <Pencil aria-hidden className="size-3.5 shrink-0" />
                            </button>
                        }
                    >
                        <div className="grid gap-4">
                            {editingDetails && (
                                <div className="grid gap-3 rounded-xl bg-canvas p-3">
                                    <div className="grid gap-1.5">
                                        <Combobox
                                            items={customers}
                                            matches={(option, term) =>
                                                searchable(`${option.name} ${option.company_name ?? ''}`).includes(
                                                    term,
                                                ) || option.phone.includes(term.replace(/^0/, ''))
                                            }
                                            itemKey={(option) => option.id}
                                            renderItem={(option) => (
                                                <span className="flex min-w-0 flex-1 items-center justify-between gap-3">
                                                    <span className="truncate font-medium">{option.name}</span>
                                                    <span className="text-xs text-muted">
                                                        <Phone phone={option.phone} />
                                                    </span>
                                                </span>
                                            )}
                                            onSelect={(option) => setCustomerId(option.id)}
                                            selectedText={customer?.name}
                                            nameOf={(option) => option.name}
                                            onCreate={canAddCustomer ? setNewCustomer : undefined}
                                            icon={UserRound}
                                            label={t('pos.customer')}
                                            placeholder={t('invoices.choose_customer')}
                                            empty={t('app.no_results')}
                                            compact
                                        />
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
                                    <fieldset className="grid gap-1.5">
                                        <legend className="mb-1.5 text-xs font-medium text-muted">
                                            {t('pos.payment')}
                                        </legend>
                                        <div className="flex flex-wrap gap-2">
                                            {payment_methods.map((candidate) => (
                                                <label
                                                    key={candidate}
                                                    className={`flex min-h-9 cursor-pointer items-center gap-1.5 rounded-[10px] border px-3 text-sm font-medium transition-colors has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand ${method === candidate ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-canvas hover:bg-line/60'}`}
                                                >
                                                    <input
                                                        type="radio"
                                                        name="method"
                                                        value={candidate}
                                                        checked={method === candidate}
                                                        onChange={() => setMethod(candidate)}
                                                        className="sr-only"
                                                    />
                                                    <MethodIcon method={candidate} />
                                                    {t(`payments.method.${candidate}`)}
                                                </label>
                                            ))}
                                        </div>
                                    </fieldset>
                                </div>
                            )}

                            {lines.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                                    {t('pos.cart_empty')}
                                </p>
                            ) : (
                                <ul className="divide-y divide-line">
                                    {lines.map(({ product, quantity, typed, price, total: lineSum }) => (
                                        <li key={product.id} className="grid gap-2 py-3 first:pt-0">
                                            <div className="flex items-start justify-between gap-3">
                                                <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                                                    {product.name}
                                                </span>
                                                <span className="font-semibold">
                                                    <Money value={Number(lineSum)} compact />
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-2 text-sm text-muted">
                                                <span className="inline-flex items-center rounded-lg border border-line bg-canvas dark:bg-white/5">
                                                    <IconButton
                                                        icon={Minus}
                                                        className="size-9!"
                                                        label="−"
                                                        onClick={() => change(product.id, -1000)}
                                                    />
                                                    <bdi
                                                        dir="ltr"
                                                        className="min-w-8 text-center font-semibold text-ink tabular-nums"
                                                    >
                                                        {formatQuantity(quantity)}
                                                    </bdi>
                                                    <IconButton
                                                        icon={Plus}
                                                        className="size-9!"
                                                        label="+"
                                                        onClick={() => {
                                                            beep('add');
                                                            change(product.id, 1000);
                                                        }}
                                                    />
                                                </span>
                                                <span aria-hidden>×</span>
                                                <input
                                                    dir="ltr"
                                                    inputMode="decimal"
                                                    aria-label={t('pos.price')}
                                                    aria-invalid={price === null}
                                                    value={typed ?? moneyInput(product.default_price, true)}
                                                    onChange={(event) => setPrice(product.id, event.target.value)}
                                                    onFocus={(event) => event.target.select()}
                                                    className={`h-9 w-24 min-w-0 rounded-lg border bg-surface px-2 text-end text-sm tabular-nums text-ink outline-none focus:border-brand focus:ring-2 focus:ring-brand/15 dark:bg-white/5 ${price === null ? 'border-danger-text' : 'border-line'}`}
                                                />
                                                <IconButton
                                                    icon={Trash2}
                                                    className="ms-auto size-9! hover:bg-danger-soft! hover:text-danger-text!"
                                                    label={t('pos.clear')}
                                                    onClick={() => change(product.id, -quantity)}
                                                />
                                            </div>
                                        </li>
                                    ))}
                                </ul>
                            )}

                            {problem && <p className="text-sm text-danger-text">{tMessage(problem)}</p>}

                            <div className="grid grid-cols-[1fr_auto] gap-2 border-t border-line pt-4">
                                <PayButton
                                    disabled={processing || lines.length === 0 || !pricesValid}
                                    onPay={() => charge(false)}
                                    onPayAndPrint={() => charge(true)}
                                >
                                    <span>
                                        {t('pos.charge')}
                                        {lines.length > 0 && (
                                            <>
                                                {' · '}
                                                <Money value={Number(total)} compact />
                                            </>
                                        )}
                                    </span>
                                </PayButton>
                                <Button
                                    type="button"
                                    variant="secondary"
                                    disabled={lines.length === 0}
                                    onClick={() => setCart(new Map())}
                                >
                                    {t('pos.clear')}
                                </Button>
                            </div>
                        </div>
                    </Card>
                </div>
            </div>

            {lines.length > 0 && (
                <div className="sticky bottom-0 z-10 -mx-4 flex items-center justify-between gap-3 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur lg:hidden">
                    <span className="text-lg font-semibold">
                        <Money value={Number(total)} compact />
                    </span>
                    <Button
                        type="button"
                        icon={ShoppingCart}
                        onClick={() => cartCard.current?.scrollIntoView({ behavior: 'smooth' })}
                    >
                        {t('pos.view_cart')} ({lines.length})
                    </Button>
                </div>
            )}
            <CustomerDialog
                open={newCustomer !== null}
                customer={null}
                name={newCustomer ?? undefined}
                onClose={() => setNewCustomer(null)}
            />
        </AppLayout>
    );
}

/** Pay, with a menu beside it for Pay and print; laid out like the invoice page's PDF button. */
function PayButton({
    disabled,
    onPay,
    onPayAndPrint,
    children,
}: {
    disabled: boolean;
    onPay: () => void;
    onPayAndPrint: () => void;
    children: ReactNode;
}) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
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

    const part =
        'inline-flex min-h-11 items-center justify-center gap-2 text-sm font-medium text-white hover:bg-black/10 disabled:cursor-not-allowed disabled:opacity-50';

    return (
        <div
            ref={root}
            onBlur={(event) => {
                if (!root.current?.contains(event.relatedTarget)) {
                    setOpen(false);
                }
            }}
            data-tour="sale.charge"
            className="relative flex rounded-[10px] bg-brand"
        >
            <button
                type="button"
                disabled={disabled}
                onClick={onPay}
                className={`${part} flex-1 rounded-s-[10px] px-4`}
            >
                <Check aria-hidden className="size-4 shrink-0" />
                {children}
            </button>
            <button
                ref={toggle}
                type="button"
                disabled={disabled}
                aria-label={t('pos.charge_options')}
                title={t('pos.charge_options')}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className={`${part} w-11 shrink-0 rounded-e-[10px] border-s border-white/30`}
            >
                <ChevronDown aria-hidden className={`size-4 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
                <div
                    role="menu"
                    aria-label={t('pos.charge_options')}
                    className="absolute end-0 bottom-full z-20 mb-2 grid w-56 max-w-[calc(100vw-2rem)] gap-0.5 rounded-xl border border-line bg-surface p-1 text-ink shadow-lg"
                >
                    <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                            setOpen(false);
                            onPayAndPrint();
                        }}
                        className="flex min-h-11 items-center gap-3 rounded-lg px-3 text-start text-sm hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none dark:hover:bg-white/5"
                    >
                        <Printer aria-hidden className="size-4 shrink-0" />
                        {t('pos.charge_print')}
                    </button>
                </div>
            )}
        </div>
    );
}
