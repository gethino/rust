import {
    Banknote,
    BatteryFull,
    CircleCheck,
    FileText,
    MessageCircle,
    Package,
    Search,
    ShoppingCart,
    Signal,
    TrendingUp,
    Users,
    Wifi,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { StatusBadge } from '@/components/InvoiceList';
import { MethodIcon } from '@/components/MethodPicker';
import { Button, Ltr, Money } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { Copy } from '@/pages/landing/copy';
import { RollingMoney, useVisibleInterval } from '@/pages/landing/Visuals';

const sales = [
    { id: 12, customer: 0, amount: 790_000 },
    { id: 10, customer: 4, amount: 2_037_500 },
    { id: 8, customer: 1, amount: 510_000 },
    { id: 7, customer: 3, amount: 1_250_000 },
];
/** Already paid when the demo starts, so the list shows both states. */
const settled = [sales[0].id];
const owed = sales.reduce((sum, sale) => sum + sale.amount, 0);
const methods = ['cash', 'card', 'bank_transfer'] as const;
const invoiceNumber = (id: number) => `INV-${String(id).padStart(4, '0')}`;

const tabs = [
    { label: 'invoices.title', icon: FileText },
    { label: 'pos.title', icon: ShoppingCart },
    { label: 'customers.title', icon: Users },
    { label: 'products.title', icon: Package },
] as const;

/** A phone collecting what is owed: tap "Collect", pick how, and the invoice turns paid. */
export function PhoneVisual({ text }: { text: Copy['live'] }) {
    const { t } = useLocale();
    const [paid, setPaid] = useState<number[]>(settled);
    const [open, setOpen] = useState<number | null>(null);
    const [method, setMethod] = useState<(typeof methods)[number]>('cash');
    const [sent, setSent] = useState<number | null>(null);
    const hold = useRef(0);
    const due = sales.filter((sale) => !paid.includes(sale.id));
    const sheet = sales.find((sale) => sale.id === open);
    const paidTotal = sales.filter((sale) => paid.includes(sale.id)).reduce((sum, sale) => sum + sale.amount, 0);

    const collect = (id: number) => {
        setSent(null);
        setOpen(id);
    };
    const record = () => {
        if (open === null) return;
        setPaid([...paid, open]);
        setSent(open);
        setOpen(null);
    };

    const ref = useVisibleInterval(() => {
        if (open !== null) {
            record();
        } else if (due.length > 1) {
            collect(due[0].id);
        } else if (++hold.current >= 2) {
            hold.current = 0;
            setPaid(settled);
            setSent(null);
        }
    }, 2100);

    return (
        <div ref={ref} className="relative mx-auto w-full max-w-80 text-ink">
            <div className="rounded-[3.25rem] bg-ink p-2.5 shadow-2xl ring-1 shadow-ink/40 ring-white/20">
                <div className="relative flex aspect-[9/19.5] flex-col overflow-hidden rounded-[2.7rem] bg-canvas">
                    <div
                        aria-hidden
                        dir="ltr"
                        className="flex h-12 shrink-0 items-center justify-between px-7 text-[13px] font-bold"
                    >
                        <span>9:41</span>
                        <span className="absolute top-2.5 left-1/2 h-6 w-24 -translate-x-1/2 rounded-full bg-ink" />
                        <span className="flex items-center gap-1">
                            <Signal className="size-3.5" />
                            <Wifi className="size-3.5" />
                            <BatteryFull className="size-5" />
                        </span>
                    </div>

                    <div className="flex items-center justify-between gap-3 px-4 pb-3">
                        <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-muted">{text.design.company}</p>
                            <p className="truncate text-xl font-extrabold">{t('invoices.title')}</p>
                        </div>
                        <span
                            aria-hidden
                            className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface"
                        >
                            <Search className="size-5" />
                        </span>
                    </div>

                    <div className="mx-4 grid gap-2 rounded-3xl bg-ink p-4 text-white">
                        <p className="text-sm text-white/70">{t('invoices.balance')}</p>
                        <p className="text-3xl font-extrabold">
                            <RollingMoney value={owed - paidTotal} currencyClassName="text-base text-white/70" />
                        </p>
                        <span aria-hidden className="h-2 overflow-hidden rounded-full bg-white/15">
                            <span
                                className="block h-full rounded-full bg-brand transition-[width] duration-700"
                                style={{ width: `${(paidTotal / owed) * 100}%` }}
                            />
                        </span>
                    </div>

                    <ul className="mt-3 grid gap-2 px-4">
                        {sales.map((sale) => (
                            <li
                                key={sale.id}
                                className="flex h-[4.5rem] items-center gap-3 rounded-2xl border border-line bg-surface px-3"
                            >
                                <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-bold">
                                        {text.board.customers[sale.customer]}
                                    </span>
                                    <span className="block text-sm font-semibold text-muted">
                                        <Money value={sale.amount} compact />
                                    </span>
                                </span>
                                {paid.includes(sale.id) ? (
                                    <span className="lp-pop">
                                        <StatusBadge status="paid" />
                                    </span>
                                ) : (
                                    <Button type="button" icon={Banknote} onClick={() => collect(sale.id)}>
                                        {t('board.pay')}
                                    </Button>
                                )}
                            </li>
                        ))}
                    </ul>

                    <div
                        aria-hidden
                        className="mt-auto grid grid-cols-4 border-t border-line bg-surface px-2 pt-2 pb-5 text-center"
                    >
                        {tabs.map(({ label, icon: Icon }, index) => (
                            <span
                                key={label}
                                className={`grid justify-items-center gap-1 text-[10px] font-semibold ${index === 0 ? 'text-brand-text' : 'text-muted'}`}
                            >
                                <Icon className="size-5" />
                                <span className="max-w-full truncate">{t(label)}</span>
                            </span>
                        ))}
                    </div>

                    {sheet && (
                        <div className="absolute inset-0 flex flex-col justify-end bg-ink/40">
                            <div className="lp-rise grid gap-4 rounded-t-[2rem] bg-surface p-5 pb-8">
                                <span aria-hidden className="mx-auto h-1.5 w-12 rounded-full bg-line" />
                                <div className="text-center">
                                    <p className="text-sm text-muted">
                                        {text.board.customers[sheet.customer]} · <Ltr>{invoiceNumber(sheet.id)}</Ltr>
                                    </p>
                                    <p className="text-4xl font-extrabold">
                                        <Money value={sheet.amount} compact currencyClassName="text-lg" />
                                    </p>
                                </div>
                                <div className="grid grid-cols-3 gap-2">
                                    {methods.map((option) => (
                                        <button
                                            key={option}
                                            type="button"
                                            aria-pressed={option === method}
                                            onClick={() => setMethod(option)}
                                            className={`grid min-h-20 cursor-pointer place-content-center justify-items-center gap-1 rounded-2xl border-2 px-1 text-center text-xs font-semibold ${option === method ? 'border-brand bg-brand-soft text-brand-text' : 'border-line text-muted'}`}
                                        >
                                            <MethodIcon method={option} />
                                            {t(`payments.method.${option}`)}
                                        </button>
                                    ))}
                                </div>
                                <Button type="button" icon={CircleCheck} onClick={record} className="min-h-14 w-full">
                                    {t('payments.record')}
                                </Button>
                            </div>
                        </div>
                    )}

                    {sent !== null && (
                        <p
                            role="status"
                            className="lp-pop absolute inset-x-3 top-12 flex items-center gap-3 rounded-2xl border border-line bg-surface p-3 text-sm font-semibold shadow-xl"
                        >
                            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                                <MessageCircle aria-hidden className="size-5" />
                            </span>
                            <span className="min-w-0">
                                {text.phone.sent}
                                <span className="block text-xs font-medium text-muted">
                                    <Ltr>{invoiceNumber(sent)}</Ltr>
                                </span>
                            </span>
                        </p>
                    )}
                </div>
            </div>

            <div className="absolute -end-24 top-40 hidden items-center gap-3 rounded-2xl bg-surface p-4 shadow-2xl shadow-ink/30 sm:flex">
                <span className="inline-flex size-11 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                    <TrendingUp aria-hidden className="size-6" />
                </span>
                <span>
                    <span className="block text-xs font-medium text-muted">{text.phone.collected}</span>
                    <span className="block text-lg font-extrabold">
                        <RollingMoney value={paidTotal} currencyClassName="text-xs" />
                    </span>
                </span>
            </div>
        </div>
    );
}
