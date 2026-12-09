import { Link } from '@inertiajs/react';
import { Eye, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { IconButton, Ltr, Money } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { formatMoney, formatQuantity } from '@/lib/money';
import type { InvoiceItem, InvoiceRow } from '@/types';

/** An eye button that opens a dialog with just the invoice's line items and a way to the full invoice. */
export function InvoiceQuickLook({ invoice }: { invoice: InvoiceRow }) {
    const { t } = useLocale();
    const dialog = useRef<HTMLDialogElement>(null);
    const [open, setOpen] = useState(false);

    return (
        <>
            <IconButton
                icon={Eye}
                label={t('invoices.quick_look')}
                onClick={() => {
                    setOpen(true);
                    dialog.current?.showModal();
                }}
            />
            <dialog
                ref={dialog}
                onClose={() => setOpen(false)}
                onClick={(event) => event.target === dialog.current && dialog.current?.close()}
                className="m-auto w-[min(32rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
            >
                {open && <Items invoice={invoice} close={() => dialog.current?.close()} />}
            </dialog>
        </>
    );
}

function Items({ invoice, close }: { invoice: InvoiceRow; close: () => void }) {
    const { t, locale } = useLocale();
    const [items, setItems] = useState<InvoiceItem[] | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let current = true;
        fetch(`/invoices/${invoice.id}/items`, { headers: { Accept: 'application/json' } })
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error(String(response.status)))))
            .then((data: InvoiceItem[]) => current && setItems(data))
            .catch(() => current && setFailed(true));

        return () => {
            current = false;
        };
    }, [invoice.id]);

    return (
        <div className="grid max-h-[80dvh] grid-rows-[auto_minmax(0,1fr)_auto]">
            <header className="flex items-center justify-between gap-3 border-b border-line px-4 py-3">
                <div className="min-w-0">
                    <p className="font-semibold">
                        <Ltr>{invoice.number}</Ltr>
                    </p>
                    <p className="truncate text-sm text-muted">{invoice.customer_name}</p>
                </div>
                <IconButton icon={X} label={t('app.close')} onClick={close} />
            </header>

            <div className="overflow-y-auto px-4 py-2">
                {failed ? (
                    <p className="py-6 text-center text-sm text-muted">{t('app.error')}</p>
                ) : items === null ? (
                    <p className="py-6 text-center text-sm text-muted">{t('app.loading')}</p>
                ) : (
                    <ul className="divide-y divide-line">
                        {items.map((item) => (
                            <li key={item.id} className="flex items-start justify-between gap-3 py-3">
                                <div className="min-w-0">
                                    <p className="font-medium break-words">{item.description}</p>
                                    <p className="text-sm text-muted">
                                        <Ltr>{formatQuantity(item.quantity)}</Ltr>{' '}
                                        {locale === 'en' ? item.unit_en : item.unit_ar} ×{' '}
                                        <Ltr>{formatMoney(item.unit_price, true)}</Ltr>
                                    </p>
                                </div>
                                <p className="shrink-0 text-base font-bold">
                                    <Money value={item.line_total} compact />
                                </p>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3">
                <p className="text-2xl font-bold">
                    <Money value={invoice.total_amount} compact />
                </p>
                <Link
                    href={`/invoices/${invoice.id}`}
                    className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-sm font-semibold text-white hover:bg-brand-strong"
                >
                    {t('invoices.open_full')}
                </Link>
            </footer>
        </div>
    );
}
