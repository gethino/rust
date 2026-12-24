import {
    BadgeCheck,
    Banknote,
    Check,
    CircleCheck,
    CircleCheckBig,
    FolderKanban,
    Hourglass,
    Minus,
    Plus,
    ReceiptText,
    ShoppingCart,
    UserRound,
    Wallet,
} from 'lucide-react';
import { type ReactNode, type Ref, useEffect, useRef, useState } from 'react';

import { StatusBadge } from '@/components/InvoiceList';
import { MethodIcon } from '@/components/MethodPicker';
import { Badge, Button, Card, Ltr, Money, Stat } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { Copy, ProjectEntry } from '@/pages/landing/copy';

// The demos are built from the app's own components, so they change with it.

const reducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `tick` every `ms` while the element is on screen; does nothing for people who prefer reduced motion. */
export function useVisibleInterval(tick: () => void, ms: number) {
    const ref = useRef<HTMLDivElement>(null);
    const latest = useRef(tick);
    latest.current = tick;

    useEffect(() => {
        const el = ref.current;

        if (!el || reducedMotion()) {
            return;
        }

        let timer: number | undefined;
        const observer = new IntersectionObserver(([entry]) => {
            window.clearInterval(timer);
            timer = entry.isIntersecting ? window.setInterval(() => latest.current(), ms) : undefined;
        });

        observer.observe(el);

        return () => {
            observer.disconnect();
            window.clearInterval(timer);
        };
    }, [ms]);

    return ref;
}

/** An amount that rolls to its new value instead of jumping. */
export function RollingMoney({ value, currencyClassName }: { value: number; currencyClassName?: string }) {
    const [shown, setShown] = useState(value);
    const from = useRef(value);

    useEffect(() => {
        const start = performance.now();
        const origin = from.current;
        let request = requestAnimationFrame(function frame(now) {
            const progress = reducedMotion() ? 1 : Math.min(1, Math.max(0, now - start) / 600);
            const eased = origin + (value - origin) * (1 - (1 - progress) ** 3);
            // Whole dinars on the way, so the decimals don't flicker.
            from.current = progress < 1 ? Math.round(eased / 1000) * 1000 : value;
            setShown(from.current);

            if (progress < 1) {
                request = requestAnimationFrame(frame);
            }
        });

        return () => cancelAnimationFrame(request);
    }, [value]);

    return (
        <span className="whitespace-nowrap tabular-nums">
            <Money value={shown} compact currencyClassName={currencyClassName} />
        </span>
    );
}

const stages = ['proforma', 'final', 'paid'] as const;
type Stage = (typeof stages)[number];

const amounts = [620, 1990, 720, 485, 3200, 1230].map((dinars) => dinars * 1000);
const VISIBLE_PAID = 2;
const column = (stage: Stage, inset: string) => ({
    insetInlineStart: `calc(${stages.indexOf(stage) * 33.333}% + ${inset})`,
    width: `calc(33.333% - 2 * ${inset})`,
});
/** Cards in a column are all as tall as each other, so a card's place follows from how many are above it. */
const cardTop = (stage: Stage, row: number) =>
    `calc(3rem + ${row} * (var(${stage === 'paid' ? '--paid-card' : '--open-card'}) + 0.5rem))`;

/** The app's invoice board playing by itself: a card lifts, its new column makes room, and it lands there. */
export function HeroBoard({ text }: { text: Copy['live'] }) {
    const { t } = useLocale();
    const [cards, setCards] = useState<{ id: number; stage: Stage }[]>([
        { id: 46, stage: 'proforma' },
        { id: 45, stage: 'proforma' },
        { id: 44, stage: 'final' },
        { id: 43, stage: 'final' },
        { id: 42, stage: 'paid' },
    ]);
    const [paidTotal, setPaidTotal] = useState(12);
    const [lifted, setLifted] = useState<number | null>(null);
    const [landed, setLanded] = useState<number | null>(null);
    const step = useRef(0);
    const landing = useRef<number | undefined>(undefined);

    useEffect(() => () => window.clearTimeout(landing.current), []);

    const next = (stage: Stage): Stage => (stage === 'proforma' ? 'final' : 'paid');
    const move = (card: { id: number; stage: Stage }) => {
        if (lifted !== null) {
            return;
        }

        setLifted(card.id);
        landing.current = window.setTimeout(() => {
            const to = next(card.stage);
            setCards((all) => all.map((other) => (other.id === card.id ? { ...other, stage: to } : other)));
            setPaidTotal((total) => (to === 'paid' ? total + 1 : total));
            setLanded(card.id);
            setLifted(null);
        }, 750);
    };

    // Newest first, like the app's board.
    const inStage = (stage: Stage) => cards.filter((card) => card.stage === stage).sort((a, b) => b.id - a.id);

    const ref = useVisibleInterval(() => {
        const open = inStage('proforma');
        const final = inStage('final');

        switch (step.current++ % 3) {
            case 0:
                if (final.length > 0) move(final[final.length - 1]);
                break;
            case 1:
                if (open.length > 1 && final.length < 2) move(open[open.length - 1]);
                break;
            default:
                if (open.length < 2) {
                    const id = Math.max(...cards.map((card) => card.id)) + 1;
                    const old = inStage('paid').slice(VISIBLE_PAID + 1);
                    setCards([...cards.filter((card) => !old.includes(card)), { id, stage: 'proforma' }]);
                }
        }
    }, 1900);

    const moving = cards.find((card) => card.id === lifted);
    const target = moving && next(moving.stage);
    const slot = target ? inStage(target).filter((card) => card.id > moving.id).length : -1;

    return (
        <div ref={ref} className="rounded-2xl border border-line bg-surface p-2 shadow-xl sm:p-4">
            <div
                aria-hidden
                className="relative h-[23rem] overflow-hidden select-none [--open-card:7.625rem] [--paid-card:4.75rem] sm:h-[21.5rem] sm:[--open-card:6.75rem] sm:[--paid-card:3.875rem]"
            >
                {stages.map((stage) => (
                    <div
                        key={stage}
                        className={`absolute inset-y-0 rounded-2xl border transition-colors duration-300 ${target === stage ? 'border-brand bg-brand-soft' : 'border-line bg-canvas'}`}
                        style={column(stage, '3px')}
                    >
                        <div className="flex items-center justify-between px-2 pt-3 sm:px-4">
                            <StatusBadge status={stage} />
                            <span className="text-sm text-muted max-sm:hidden">
                                <Ltr>{stage === 'paid' ? paidTotal : inStage(stage).length}</Ltr>
                            </span>
                        </div>
                    </div>
                ))}

                {target && (
                    <div
                        className="lp-pop absolute rounded-xl border-2 border-dashed border-brand bg-brand-soft/60"
                        style={{
                            ...column(target, '10px'),
                            top: cardTop(target, slot),
                            height: `var(${target === 'paid' ? '--paid-card' : '--open-card'})`,
                        }}
                    />
                )}

                {[...cards]
                    .sort((a, b) => a.id - b.id)
                    .map((card) => {
                        const { id, stage } = card;
                        const place = inStage(stage).indexOf(card);
                        const row = stage === target && place >= slot ? place + 1 : place;
                        const isLifted = id === lifted;
                        const amount = amounts[id % amounts.length];

                        return (
                            <article
                                key={id}
                                className={`lp-pop absolute grid grid-cols-[minmax(0,1fr)] content-start gap-1 overflow-hidden rounded-xl border bg-surface p-2 transition-[inset-inline-start,top,height,opacity,box-shadow,scale,rotate] duration-500 ease-in-out motion-reduce:transition-none sm:p-2.5 ${isLifted ? 'z-20 scale-[1.03] rotate-1 border-brand shadow-xl' : 'border-line'} ${id === landed ? 'z-10' : ''} ${stage === 'paid' && row >= VISIBLE_PAID + (target === 'paid' ? 1 : 0) ? 'opacity-0' : ''}`}
                                style={{
                                    ...column(stage, '10px'),
                                    top: cardTop(stage, row),
                                    height: `var(${stage === 'paid' ? '--paid-card' : '--open-card'})`,
                                }}
                            >
                                <div className="flex justify-between gap-x-2 max-sm:flex-col">
                                    <span className="min-w-0 truncate text-xs font-medium sm:text-sm">
                                        {text.board.customers[id % text.board.customers.length]}
                                    </span>
                                    <span className="text-sm font-semibold whitespace-nowrap">
                                        <Money value={amount} compact />
                                    </span>
                                </div>
                                <span className="truncate text-xs text-muted">
                                    <Ltr>
                                        {stage === 'proforma' ? 'PRO' : 'INV'}-{String(id).padStart(4, '0')}
                                    </Ltr>
                                </span>
                                {stage !== 'paid' && (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        tabIndex={-1}
                                        icon={stage === 'proforma' ? BadgeCheck : Banknote}
                                        onClick={() => move(card)}
                                        className={`mt-1 min-h-9! w-fit max-w-full min-w-0 px-3! text-xs! max-sm:w-full max-sm:px-1! max-sm:[&>svg]:hidden ${isLifted ? 'border-brand! bg-brand-soft! text-brand-text!' : ''}`}
                                    >
                                        <span className="truncate">
                                            {stage === 'proforma' ? t('invoices.finalize') : t('board.pay')}
                                        </span>
                                    </Button>
                                )}
                            </article>
                        );
                    })}
            </div>
            <p className="mt-3 text-center text-sm text-muted">{text.board.hint}</p>
        </div>
    );
}

const payments = [
    { method: 'cash', amount: 400_000 },
    { method: 'card', amount: 500_000 },
    { method: 'bank_transfer', amount: 300_000 },
] as const;
const payTotal = payments.reduce((sum, payment) => sum + payment.amount, 0);

/** An invoice's totals and payments, as its page shows them, until it is paid in full. */
export function PayVisual({ text }: { text: Copy['live'] }) {
    const { t } = useLocale();
    const [count, setCount] = useState(0);
    const hold = useRef(0);
    const paid = payments.slice(0, count).reduce((sum, payment) => sum + payment.amount, 0);
    const done = count === payments.length;

    const ref = useVisibleInterval(() => {
        if (!done) {
            setCount(count + 1);
        } else if (++hold.current >= 2) {
            hold.current = 0;
            setCount(0);
        }
    }, 1900);

    return (
        <Demo ref={ref}>
            <Card
                title={text.pay.customer}
                icon={ReceiptText}
                actions={
                    <span key={String(done)} className="lp-bump">
                        <StatusBadge status={done ? 'paid' : 'final'} />
                    </span>
                }
            >
                <dl className="grid gap-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                        <dt className="font-semibold">
                            {t('invoices.total')} · <Ltr>{text.pay.invoice}</Ltr>
                        </dt>
                        <dd className="text-xl font-bold">
                            <Money value={payTotal} compact currencyClassName="text-sm font-semibold" />
                        </dd>
                    </div>
                    <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted">{t('invoices.paid')}</dt>
                        <dd className="font-semibold">
                            <RollingMoney value={paid} />
                        </dd>
                    </div>
                    <div
                        className={`flex min-h-12 items-center justify-between gap-3 rounded-xl px-3 transition-colors duration-500 ${done ? 'bg-brand-soft text-brand-text' : 'bg-warning-soft text-warning-text'}`}
                    >
                        <dt className="font-semibold">{t('invoices.balance')}</dt>
                        <dd className="text-lg font-bold">
                            <RollingMoney value={payTotal - paid} currencyClassName="text-sm" />
                        </dd>
                    </div>
                </dl>

                <ul className="mt-4 min-h-44 border-t border-line pt-1">
                    {payments.slice(0, count).map((payment) => (
                        <li
                            key={payment.method}
                            className="lp-pop flex items-center justify-between gap-3 border-b border-line py-3 text-sm last:border-b-0"
                        >
                            <span className="flex items-center gap-2 text-muted">
                                <MethodIcon method={payment.method} />
                                {t(`payments.method.${payment.method}`)}
                            </span>
                            <span className="font-semibold">
                                <Money value={payment.amount} compact />
                            </span>
                        </li>
                    ))}
                </ul>

                <Button
                    type="button"
                    icon={done ? CircleCheck : Check}
                    onClick={() => setCount(done ? 0 : count + 1)}
                    className="w-full"
                >
                    {done ? (
                        t('invoices.status.paid')
                    ) : (
                        <span>
                            {t('payments.record')} · <Money value={payments[count].amount} compact />
                        </span>
                    )}
                </Button>
            </Card>
        </Demo>
    );
}

const taps = [0, 2, 0, 1];

/** The till: tapping a product adds it to the cart, and charging records the sale. */
export function PosVisual({ text }: { text: Copy['live'] }) {
    const { t } = useLocale();
    const { products } = text.pos;
    const [cart, setCart] = useState<Record<number, number>>({});
    const [tapped, setTapped] = useState<number | null>(null);
    const [sold, setSold] = useState(false);
    const step = useRef(0);
    const lines = Object.entries(cart).map(([index, quantity]) => ({ product: products[Number(index)], quantity }));
    const total = lines.reduce((sum, line) => sum + line.product.price * line.quantity, 0);

    const change = (index: number, by: number) => {
        const quantity = (sold ? 0 : (cart[index] ?? 0)) + by;
        const { [index]: _, ...rest } = sold ? {} : cart;
        setCart(quantity > 0 ? { ...(sold ? {} : cart), [index]: quantity } : rest);
        setSold(false);
    };
    const tap = (index: number) => {
        change(index, 1);
        setTapped(index);
    };
    const charge = () => {
        setTapped(null);
        setSold(true);
    };

    const ref = useVisibleInterval(() => {
        const at = step.current++ % (taps.length + 2);

        if (at < taps.length) {
            tap(taps[at]);
        } else if (at === taps.length) {
            charge();
        }
    }, 1400);

    return (
        <Demo ref={ref}>
            <Card
                title={t('pos.title')}
                icon={ShoppingCart}
                actions={<Badge icon={UserRound}>{text.pos.walkIn}</Badge>}
            >
                <div className="grid gap-4">
                    <ul className="grid grid-cols-2 gap-3">
                        {products.map((product, index) => (
                            <li key={product.name}>
                                <button
                                    type="button"
                                    onClick={() => tap(index)}
                                    className={`relative grid h-full min-h-24 w-full grid-cols-[minmax(0,1fr)] content-between gap-2 rounded-xl border p-3 text-start transition-[color,background-color,border-color,scale] duration-200 hover:border-brand hover:bg-brand-soft active:scale-95 ${tapped === index ? 'border-brand bg-brand-soft' : 'border-line bg-canvas'}`}
                                >
                                    <span
                                        key={cart[index] ?? 0}
                                        aria-hidden
                                        className="lp-bump absolute end-2 top-2 inline-flex size-6 items-center justify-center rounded-full bg-brand-soft text-brand-text"
                                    >
                                        <Plus className="size-3.5" />
                                    </span>
                                    <span className="grid gap-0.5 pe-6">
                                        <span className="truncate text-[11px] font-medium text-muted">
                                            {product.category}
                                        </span>
                                        <span className="text-sm leading-snug font-semibold">{product.name}</span>
                                    </span>
                                    <span className="text-base font-bold text-brand-text">
                                        <Money value={product.price} compact />
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>

                    <div className="min-h-44">
                        {sold ? (
                            <p className="lp-pop flex items-center gap-2 rounded-2xl border border-brand/30 bg-brand-soft px-4 py-3 font-medium text-brand-text">
                                <Check aria-hidden className="size-5" />
                                {t('pos.sold', { number: 'INV-0047' })}
                            </p>
                        ) : lines.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-line px-4 py-8 text-center text-sm text-muted">
                                {t('pos.cart_empty')}
                            </p>
                        ) : (
                            <ul className="divide-y divide-line">
                                {lines.map(({ product, quantity }) => (
                                    <li
                                        key={product.name}
                                        className="lp-pop flex items-center justify-between gap-3 py-2.5 text-sm"
                                    >
                                        <span className="min-w-0 flex-1 truncate font-medium">{product.name}</span>
                                        <span className="inline-flex items-center rounded-lg border border-line bg-canvas text-muted">
                                            <button
                                                type="button"
                                                aria-label="−"
                                                onClick={() => change(products.indexOf(product), -1)}
                                                className="grid size-9 place-items-center hover:text-ink"
                                            >
                                                <Minus aria-hidden className="size-4" />
                                            </button>
                                            <bdi
                                                key={quantity}
                                                dir="ltr"
                                                className="lp-bump min-w-5 text-center font-semibold text-ink tabular-nums"
                                            >
                                                {quantity}
                                            </bdi>
                                            <button
                                                type="button"
                                                aria-label="+"
                                                onClick={() => change(products.indexOf(product), 1)}
                                                className="grid size-9 place-items-center hover:text-ink"
                                            >
                                                <Plus aria-hidden className="size-4" />
                                            </button>
                                        </span>
                                        <span className="w-20 text-end font-semibold">
                                            <Money value={product.price * quantity} compact />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </div>

                    <Button type="button" icon={Check} disabled={sold || total === 0} onClick={charge}>
                        <span>
                            {t('pos.charge')}
                            {!sold && total > 0 && (
                                <>
                                    {' · '}
                                    <RollingMoney value={total} />
                                </>
                            )}
                        </span>
                    </Button>
                </div>
            </Card>
        </Demo>
    );
}

const phoneSales = [
    { id: 12, customer: 0, amount: 790_000 },
    { id: 10, customer: 4, amount: 2_037_500 },
    { id: 8, customer: 1, amount: 510_000 },
];

/** A phone collecting what is owed, one tap at a time. */
export function PhoneVisual({ text }: { text: Copy['live'] }) {
    const { t } = useLocale();
    const [collected, setCollected] = useState<number[]>([]);
    const hold = useRef(0);
    const due = phoneSales.filter((sale) => !collected.includes(sale.id));

    const ref = useVisibleInterval(() => {
        if (due.length > 0) {
            setCollected([...collected, due[0].id]);
        } else if (++hold.current >= 2) {
            hold.current = 0;
            setCollected([]);
        }
    }, 2200);

    return (
        <div
            ref={ref}
            className="mx-auto w-full max-w-80 rounded-[2.5rem] border-[10px] border-ink bg-canvas p-3 text-ink shadow-2xl shadow-ink/30"
        >
            <span aria-hidden className="mx-auto mb-3 block h-1.5 w-20 rounded-full bg-ink/80" />
            <div className="flex items-center justify-between gap-3 rounded-2xl bg-warning-soft px-4 py-3 text-warning-text">
                <span className="font-semibold">{t('invoices.balance')}</span>
                <span className="text-xl font-extrabold">
                    <RollingMoney value={due.reduce((sum, sale) => sum + sale.amount, 0)} currencyClassName="text-sm" />
                </span>
            </div>
            <ul className="mt-3 grid gap-3">
                {phoneSales.map((sale) => {
                    const paid = collected.includes(sale.id);

                    return (
                        <li key={sale.id} className="grid gap-2 rounded-2xl border border-line bg-surface p-3">
                            <div className="flex items-start justify-between gap-2">
                                <span className="min-w-0 truncate font-semibold">
                                    {text.board.customers[sale.customer]}
                                </span>
                                <span className="font-bold whitespace-nowrap">
                                    <Money value={sale.amount} compact />
                                </span>
                            </div>
                            <div className="flex h-11 items-center justify-between gap-2">
                                <span className="text-sm text-muted">
                                    <Ltr>INV-{String(sale.id).padStart(4, '0')}</Ltr>
                                </span>
                                {paid ? (
                                    <span className="lp-pop">
                                        <StatusBadge status="paid" />
                                    </span>
                                ) : (
                                    <Button
                                        type="button"
                                        icon={Banknote}
                                        onClick={() => setCollected([...collected, sale.id])}
                                    >
                                        {t('board.pay')}
                                    </Button>
                                )}
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

const entryStyle = {
    invoice: { icon: ReceiptText, tone: 'bg-info-soft text-info-text' },
    payment: { icon: CircleCheck, tone: 'bg-brand-soft text-brand-text' },
    expense: { icon: Wallet, tone: 'bg-danger-soft text-danger-text' },
};
const VISIBLE_ENTRIES = 3;

/** A project's page filling up: each invoice, payment and expense moves its figures. */
export function ProjectVisual({ text }: { text: Copy['projects'] }) {
    const { t } = useLocale();
    const [count, setCount] = useState(() => (reducedMotion() ? text.entries.length : 1));
    const hold = useRef(0);
    const entries = text.entries.slice(0, count);
    const sum = (kind: ProjectEntry['kind']) =>
        entries.filter((entry) => entry.kind === kind).reduce((total, entry) => total + entry.amount, 0);
    const [invoiced, collected, spent] = [sum('invoice'), sum('payment'), sum('expense')];

    const ref = useVisibleInterval(() => {
        if (count < text.entries.length) {
            setCount(count + 1);
        } else if (++hold.current >= 2) {
            hold.current = 0;
            setCount(1);
        }
    }, 1900);
    const figures = [
        { label: t('projects.invoiced'), icon: ReceiptText, tone: 'info', value: invoiced },
        { label: t('projects.collected'), icon: CircleCheck, tone: 'brand', value: collected },
        { label: t('projects.balance'), icon: Hourglass, tone: 'warning', value: invoiced - collected },
        { label: t('projects.expenses'), icon: Wallet, tone: 'danger', value: spent },
    ] as const;

    return (
        <Demo ref={ref}>
            <Card
                title={text.name}
                icon={FolderKanban}
                actions={<Badge tone="success">{t('projects.status.active')}</Badge>}
            >
                <div className="grid grid-cols-2 gap-3">
                    {figures.map((figure) => (
                        <Stat key={figure.label} icon={figure.icon} tone={figure.tone} label={figure.label}>
                            <RollingMoney value={figure.value} currencyClassName="text-sm font-semibold" />
                        </Stat>
                    ))}
                </div>

                <dl className="mt-4 grid gap-3 text-sm">
                    <div className="flex items-center justify-between gap-3">
                        <dt className="text-muted">{t('projects.remaining')}</dt>
                        <dd className="font-semibold">
                            <RollingMoney value={text.agreedPrice - invoiced} />
                        </dd>
                    </div>
                    <div className="flex min-h-12 items-center justify-between gap-3 rounded-xl bg-brand-soft px-3 text-brand-text">
                        <dt className="flex items-center gap-2 font-semibold">
                            <CircleCheckBig aria-hidden className="size-4" />
                            {t('projects.profit')} ({t('projects.profit_accrual')})
                        </dt>
                        <dd className="text-lg font-bold">
                            <RollingMoney value={invoiced - spent} currencyClassName="text-sm" />
                        </dd>
                    </div>
                </dl>

                <ul className="mt-4 min-h-[12.75rem] border-t border-line">
                    {entries
                        .map((entry, index) => ({ ...entry, index }))
                        .reverse()
                        .slice(0, VISIBLE_ENTRIES)
                        .map(({ index, kind, title, by, amount }) => {
                            const { icon: Icon, tone } = entryStyle[kind];

                            return (
                                <li
                                    key={index}
                                    className="lp-drop flex h-17 items-center gap-3 border-b border-line text-sm last:border-b-0"
                                >
                                    <span
                                        className={`inline-flex size-9 shrink-0 items-center justify-center rounded-[10px] ${tone}`}
                                    >
                                        <Icon aria-hidden className="size-[18px]" />
                                    </span>
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate font-semibold">{title}</span>
                                        <span className="block truncate text-xs text-muted">{by}</span>
                                    </span>
                                    <span
                                        className={`font-semibold whitespace-nowrap ${kind === 'expense' ? 'text-danger-text' : ''}`}
                                    >
                                        <Money value={kind === 'expense' ? -amount : amount} compact />
                                    </span>
                                </li>
                            );
                        })}
                </ul>
            </Card>
        </Demo>
    );
}

export function Demo({ ref, children }: { ref: Ref<HTMLDivElement>; children: ReactNode }) {
    return (
        <div ref={ref} className="rounded-2xl shadow-lg">
            {children}
        </div>
    );
}

/** Counts up to `value` the first time the stat scrolls into view. */
export function CountUp({ value, suffix = '' }: { value: number; suffix?: string }) {
    const ref = useRef<HTMLSpanElement>(null);
    const [shown, setShown] = useState(reducedMotion() ? value : 0);

    useEffect(() => {
        const el = ref.current;

        if (!el || shown === value) {
            return;
        }

        const observer = new IntersectionObserver(([entry]) => {
            if (!entry.isIntersecting) {
                return;
            }

            observer.disconnect();
            const start = performance.now();
            const frame = (now: number) => {
                const t = Math.min(1, (now - start) / 1200);

                setShown(Math.round(value * (1 - (1 - t) ** 3)));

                if (t < 1) {
                    requestAnimationFrame(frame);
                }
            };

            requestAnimationFrame(frame);
        });

        observer.observe(el);

        return () => observer.disconnect();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [value]);

    return (
        <span ref={ref}>
            {shown.toLocaleString('en-US')}
            {suffix}
        </span>
    );
}
