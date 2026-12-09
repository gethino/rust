import { CircleCheck, Clock, FilePen, Plus, ShoppingCart } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import type { Copy } from '@/pages/landing/copy';

const reducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Runs `tick` every `ms` while the element is on screen; does nothing for people who prefer reduced motion. */
function useVisibleInterval(tick: () => void, ms: number) {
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

const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 1 });

type Stage = 0 | 1 | 2;
interface BoardCard {
    id: number;
    stage: Stage;
}

const amounts = [620, 1990, 720, 485, 3200, 1230];
const stageStyle = [
    { Icon: FilePen, tone: 'border-info-text/25 text-info-text bg-info-soft' },
    { Icon: Clock, tone: 'border-warning-text/25 text-warning-text bg-warning-soft' },
    { Icon: CircleCheck, tone: 'border-brand/40 text-brand-text bg-brand-soft' },
];
const CARD_H = 98;
const HEAD_H = 52;

/** A small self-playing board: invoices move across, get paid and are replaced. Tapping a card moves it too. */
export function HeroBoard({ text, currency }: { text: Copy['live']; currency: string }) {
    const [cards, setCards] = useState<BoardCard[]>([
        { id: 1, stage: 0 },
        { id: 2, stage: 1 },
        { id: 3, stage: 1 },
        { id: 4, stage: 2 },
    ]);
    const [phase, setPhase] = useState(0);

    const advance = (id: number) =>
        setCards((all) => all.map((c) => (c.id === id && c.stage < 2 ? { ...c, stage: (c.stage + 1) as Stage } : c)));

    const ref = useVisibleInterval(() => {
        setPhase((p) => p + 1);
        setCards((all) => {
            const first = (stage: Stage) => all.find((c) => c.stage === stage);

            switch (phase % 3) {
                case 0: {
                    const c = first(1);

                    return c ? all.map((x) => (x.id === c.id ? { ...x, stage: 2 } : x)) : all;
                }
                case 1: {
                    const c = first(0);

                    if (!c) {
                        return all;
                    }

                    const moved = all.map((x) => (x.id === c.id ? { ...x, stage: 1 as Stage } : x));

                    return moved.some((x) => x.stage === 0)
                        ? moved
                        : [...moved, { id: Math.max(...all.map((x) => x.id)) + 1, stage: 0 as Stage }];
                }
                default: {
                    const paid = all.filter((c) => c.stage === 2);
                    const kept = paid.length > 1 ? all.filter((c) => c.id !== paid[0].id) : all;
                    const next = Math.max(...all.map((c) => c.id)) + 1;

                    return kept.filter((c) => c.stage === 0).length < 2 ? [...kept, { id: next, stage: 0 }] : kept;
                }
            }
        });
    }, 1500);

    const rows: Record<number, number> = {};
    const placed = [...cards]
        .sort((a, b) => a.id - b.id)
        .map((c) => {
            const row = rows[c.stage] ?? 0;

            rows[c.stage] = row + 1;

            return { ...c, row };
        });

    return (
        <div ref={ref} className="rounded-2xl border border-line bg-surface p-4 shadow-xl sm:p-5">
            <div className="relative h-[300px] sm:h-[370px] select-none" aria-hidden>
                {text.board.columns.map((name, stage) => (
                    <div
                        key={name}
                        className="absolute top-0 bottom-0 rounded-xl bg-canvas"
                        style={{ insetInlineStart: `calc(${stage * 33.333}% + 3px)`, width: 'calc(33.333% - 6px)' }}
                    >
                        <p className="px-3 pt-3 text-sm font-bold text-muted">{name}</p>
                    </div>
                ))}
                {placed.map((c) => {
                    const { Icon, tone } = stageStyle[c.stage];
                    const no = c.id % 100;

                    return (
                        <button
                            key={c.id}
                            type="button"
                            tabIndex={-1}
                            onClick={() => advance(c.id)}
                            className="lp-pop absolute grid cursor-pointer content-between gap-1 rounded-xl border border-line bg-surface p-2.5 text-start shadow-sm transition-[inset-inline-start,top,box-shadow] duration-700 ease-in-out hover:shadow-md motion-reduce:transition-none"
                            style={{
                                insetInlineStart: `calc(${c.stage * 33.333}% + 9px)`,
                                top: HEAD_H + c.row * (CARD_H + 8),
                                width: 'calc(33.333% - 18px)',
                                height: CARD_H,
                            }}
                        >
                            <span className="flex items-center justify-between gap-1">
                                <span className="text-[11px] font-bold text-brand-text sm:text-sm">
                                    {c.stage === 0 ? 'PRO' : 'INV'}-{String(40 + no).padStart(4, '0')}
                                </span>
                                <span className={`rounded-full border p-0.5 transition-colors duration-500 ${tone}`}>
                                    <Icon className="size-3.5" />
                                </span>
                            </span>
                            <span className="truncate text-xs text-muted sm:text-sm">
                                {text.board.customers[c.id % text.board.customers.length]}
                            </span>
                            <span className="text-sm font-extrabold sm:text-base">
                                {money(amounts[c.id % amounts.length])} {currency}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className="mt-2 text-center text-sm text-muted">{text.board.hint}</p>
        </div>
    );
}

/** An invoice that collects payments until it is covered, then closes. */
export function PayVisual({ text, currency }: { text: Copy['live']; currency: string }) {
    const total = 1200;
    const step = 400;
    const [paid, setPaid] = useState(0);
    const hold = useRef(0);
    const done = paid >= total;

    const add = () => setPaid((p) => (p >= total ? 0 : Math.min(total, p + step)));
    const ref = useVisibleInterval(() => {
        if (done) {
            hold.current += 1;

            if (hold.current >= 2) {
                hold.current = 0;
                setPaid(0);
            }
        } else {
            setPaid((p) => Math.min(total, p + step));
        }
    }, 1700);

    return (
        <div ref={ref} className="grid gap-5 rounded-2xl border border-line bg-surface p-5 shadow-lg">
            <div className="flex items-start justify-between gap-3">
                <div>
                    <p className="font-bold text-brand-text">{text.pay.invoice}</p>
                    <p className="text-sm text-muted">{text.pay.customer}</p>
                </div>
                <span
                    key={String(done)}
                    className={`lp-bump inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                        done
                            ? 'border-brand/40 bg-brand-soft text-brand-text'
                            : 'border-warning-text/25 bg-warning-soft text-warning-text'
                    }`}
                >
                    {done ? <CircleCheck className="size-3.5" /> : <Clock className="size-3.5" />}
                    {done ? text.pay.done : text.pay.final}
                </span>
            </div>
            <div>
                <div className="mb-2 flex items-baseline justify-between text-sm">
                    <span className="text-muted">{text.pay.paid}</span>
                    <span className="font-extrabold">
                        <bdi dir="ltr">
                            {money(paid)} / {money(total)}
                        </bdi>{' '}
                        {currency}
                    </span>
                </div>
                <div className="h-3 overflow-hidden rounded-full bg-canvas">
                    <div
                        className="h-full rounded-full bg-brand transition-[width] duration-700 ease-out motion-reduce:transition-none"
                        style={{ width: `${(paid / total) * 100}%` }}
                    />
                </div>
            </div>
            <button
                type="button"
                onClick={add}
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 font-bold text-white hover:bg-brand-strong"
            >
                <Plus aria-hidden className="size-4" />
                {text.pay.add} · {money(step)} {currency}
            </button>
        </div>
    );
}

/** Tapping products fills a cart; the total follows. */
export function PosVisual({ text, currency }: { text: Copy['live']; currency: string }) {
    const products = text.pos.products;
    const [lines, setLines] = useState<number[]>([]);
    const [last, setLast] = useState<number | null>(null);

    const tap = (i: number) => {
        setLines((all) => (all.length >= 5 ? [i] : [...all, i]));
        setLast(i);
    };
    const [auto, setAuto] = useState(0);
    const ref = useVisibleInterval(() => {
        setAuto((a) => a + 1);
        tap([0, 2, 1, 3, 0][auto % 5]);
    }, 1300);

    const total = lines.reduce((sum, i) => sum + products[i].price, 0);

    return (
        <div ref={ref} className="grid gap-4 rounded-2xl border border-line bg-surface p-5 shadow-lg">
            <div className="grid grid-cols-2 gap-2">
                {products.map((p, i) => (
                    <button
                        key={p.name}
                        type="button"
                        onClick={() => tap(i)}
                        className={`${last === i ? 'lp-bump border-brand bg-brand-soft' : 'border-line bg-canvas'} relative rounded-xl border p-3 text-start`}
                    >
                        <Plus aria-hidden className="absolute end-2 top-2 size-4 text-brand" />
                        <span className="block text-sm font-semibold">{p.name}</span>
                        <span className="mt-1 block text-sm font-bold text-brand-text">
                            {money(p.price)} {currency}
                        </span>
                    </button>
                ))}
            </div>
            <div className="min-h-[150px] rounded-xl bg-canvas p-3">
                <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-muted">
                    <ShoppingCart aria-hidden className="size-4" />
                    {text.pos.cart}
                </p>
                {lines.map((i, n) => (
                    <p key={`${n}-${i}`} className="lp-pop flex justify-between text-sm">
                        <span>{products[i].name}</span>
                        <span className="font-semibold">{money(products[i].price)}</span>
                    </p>
                ))}
            </div>
            <div className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand px-4 font-bold text-white">
                <CircleCheck aria-hidden className="size-4" />
                {text.pos.charge} · {money(total)} {currency}
            </div>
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
