import { Link, router } from '@inertiajs/react';
import { Ban, BadgeCheck, Banknote, ChevronsLeft, ChevronsRight, Plus } from 'lucide-react';
import { Fragment, useState } from 'react';

import { confirmAction } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { PaymentForm } from '@/components/PaymentForm';
import { invoiceStatuses, StatusBadge, ViewSwitch } from '@/components/InvoiceList';
import { Button, IconButton, Ltr, LinkButton, Money } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { InvoiceRow, InvoiceStatus, PaymentMethod } from '@/types';

interface Column {
    status: InvoiceStatus;
    total: number;
    invoices: InvoiceRow[];
}

interface Props {
    columns: Column[];
    can: { finalize: boolean; cancel: boolean; record_payment: boolean };
    can_create: boolean;
    payment_methods: PaymentMethod[];
    /** Libya date. */
    today: string;
}

/** Scrollbars stay invisible until the pointer is over the scrolling area; the track keeps its width so nothing shifts. */
const quietScrollbar =
    '[scrollbar-width:thin] [scrollbar-color:transparent_transparent] hover:[scrollbar-color:var(--muted)_transparent]';

export default function InvoiceBoard({ columns, can, can_create, payment_methods, today }: Props) {
    const { t } = useLocale();
    const [paying, setPaying] = useState<InvoiceRow | null>(null);
    const [dragging, setDragging] = useState<InvoiceRow | null>(null);
    const [over, setOver] = useState<InvoiceStatus | null>(null);
    const [voidFolded, setVoidFolded] = useState(() => {
        try {
            return localStorage.getItem('board.void.folded') === '1';
        } catch {
            return false;
        }
    });
    const foldVoid = (folded: boolean) => {
        try {
            localStorage.setItem('board.void.folded', folded ? '1' : '0');
        } catch {
            // Storage can be refused; the choice still applies to this page.
        }
        setVoidFolded(folded);
    };

    const finalize = (invoice: InvoiceRow) =>
        confirmAction(
            t('invoices.finalize_confirm', { number: invoice.number }),
            () => router.post(`/invoices/${invoice.id}/finalization`),
            { confirmLabel: t('invoices.finalize') },
        );
    const cancel = (invoice: InvoiceRow) =>
        confirmAction(
            t('invoices.cancel_confirm', { number: invoice.number }),
            () => router.post(`/invoices/${invoice.id}/cancellation`),
            { confirmLabel: t('invoices.cancel'), danger: true },
        );
    const pay = (invoice: InvoiceRow) => setPaying(invoice);

    const canCancel = (invoice: InvoiceRow) =>
        can.cancel && invoice.amount_paid === 0 && (invoice.status === 'proforma' || invoice.status === 'final');
    const canFinalize = (invoice: InvoiceRow) => can.finalize && invoice.status === 'proforma';
    const canPay = (invoice: InvoiceRow) => can.record_payment && invoice.status === 'final';

    /** What dropping the dragged card on a column does; nothing for moves the invoice lifecycle doesn't allow. */
    const move = (invoice: InvoiceRow, to: InvoiceStatus): (() => void) | null => {
        if (to === 'final' && canFinalize(invoice)) return () => finalize(invoice);
        if (to === 'paid' && canPay(invoice)) return () => pay(invoice);
        if (to === 'cancelled' && canCancel(invoice)) return () => cancel(invoice);

        return null;
    };

    return (
        <AppLayout
            title={t('invoices.title')}
            subtitle={t('board.drag_hint')}
            actions={
                <>
                    <ViewSwitch active="board" />
                    {can_create && (
                        <LinkButton href="/invoices/create" icon={Plus}>
                            {t('invoices.new')}
                        </LinkButton>
                    )}
                </>
            }
        >
            <div
                data-tour="board.columns"
                className={`${quietScrollbar} -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:scroll-px-0 sm:px-0 2xl:grid ${voidFolded ? '2xl:grid-cols-[repeat(3,minmax(0,1fr))_3.5rem]' : '2xl:grid-cols-4'}`}
            >
                {invoiceStatuses.map((status) => {
                    const column = columns.find((candidate) => candidate.status === status)!;
                    const folded = status === 'cancelled' && voidFolded;
                    const droppable = dragging !== null && move(dragging, status) !== null;
                    // Where the card would sit in this column's order (newest first), so the others part to make room.
                    const slot =
                        over === status && dragging
                            ? column.invoices.filter(
                                  (other) =>
                                      other.issue_date > dragging.issue_date ||
                                      (other.issue_date === dragging.issue_date && other.id > dragging.id),
                              ).length
                            : -1;

                    return (
                        <section
                            key={status}
                            aria-label={t(`invoices.status.${status}`)}
                            onDragOver={(event) => {
                                if (droppable) {
                                    event.preventDefault();
                                    setOver(status);
                                }
                            }}
                            onDragLeave={(event) => {
                                // Moving onto a child of the column (a card, the placeholder) is not leaving it.
                                if (event.currentTarget.contains(event.relatedTarget as Node | null)) return;
                                setOver((current) => (current === status ? null : current));
                            }}
                            onDrop={(event) => {
                                event.preventDefault();
                                setOver(null);
                                if (dragging) move(dragging, status)?.();
                                setDragging(null);
                            }}
                            className={`flex max-h-[calc(100dvh-14rem)] min-h-96 shrink-0 snap-start snap-always flex-col gap-3 rounded-2xl border bg-canvas p-3 2xl:w-auto ${folded ? 'w-14 items-center' : 'w-[85%] max-w-72 sm:w-72'} ${over === status ? 'border-brand bg-brand-soft' : droppable ? 'border-dashed border-brand/50' : 'border-line'}`}
                        >
                            {folded ? (
                                <>
                                    <IconButton
                                        icon={ChevronsLeft}
                                        label={t('board.expand')}
                                        aria-expanded={false}
                                        onClick={() => foldVoid(false)}
                                        className="rtl:[&>svg]:-scale-x-100"
                                    />
                                    <span className="text-sm text-muted">
                                        <Ltr>{column.total}</Ltr>
                                    </span>
                                    <span className="mt-2 text-sm font-semibold text-muted [writing-mode:vertical-rl]">
                                        {t(`invoices.status.${status}`)}
                                    </span>
                                </>
                            ) : (
                                <header className="flex items-center justify-between px-2 py-1">
                                    <StatusBadge status={status} />
                                    <span className="flex items-center gap-1 text-sm text-muted">
                                        <Ltr>{column.total}</Ltr>
                                        {status === 'cancelled' && (
                                            <IconButton
                                                icon={ChevronsRight}
                                                label={t('board.collapse')}
                                                aria-expanded
                                                onClick={() => foldVoid(true)}
                                                className="rtl:[&>svg]:-scale-x-100"
                                            />
                                        )}
                                    </span>
                                </header>
                            )}

                            {!folded && column.invoices.length === 0 && !(over === status && dragging) && (
                                <p className="px-2 py-6 text-center text-sm text-muted">{t('board.empty')}</p>
                            )}

                            {!folded && (
                                <div
                                    className={`${quietScrollbar} -me-1 grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-3 overflow-x-hidden overflow-y-auto pe-1`}
                                >
                                    {column.invoices.map((invoice, index) => (
                                        <Fragment key={invoice.id}>
                                            {index === slot && <DropSlot invoice={dragging!} />}
                                            <article
                                                data-tour="board.card"
                                                draggable
                                                onDragStart={(event) => {
                                                    event.dataTransfer.effectAllowed = 'move';
                                                    setDragging(invoice);
                                                }}
                                                onDragEnd={() => {
                                                    setDragging(null);
                                                    setOver(null);
                                                }}
                                                className={`grid cursor-grab grid-cols-[minmax(0,1fr)] gap-1 rounded-xl border border-line bg-surface p-2.5 active:cursor-grabbing ${dragging?.id === invoice.id ? 'opacity-40' : ''}`}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="min-w-0 truncate text-sm font-medium">
                                                        {invoice.customer_name}
                                                    </span>
                                                    <span className="text-sm font-semibold whitespace-nowrap">
                                                        <Money value={invoice.total_amount} compact />
                                                    </span>
                                                </div>
                                                <div className="flex flex-wrap items-center justify-between gap-x-2 text-xs text-muted">
                                                    <span>
                                                        <Link
                                                            href={`/invoices/${invoice.id}`}
                                                            className="hover:text-brand-text hover:underline"
                                                        >
                                                            <Ltr>{invoice.number}</Ltr>
                                                        </Link>
                                                        {' · '}
                                                        <Ltr>{invoice.issue_date}</Ltr>
                                                    </span>
                                                    {invoice.status === 'final' && !canPay(invoice) && (
                                                        <span className="font-semibold text-warning-text">
                                                            {t('invoices.balance')}:{' '}
                                                            <Money
                                                                value={invoice.total_amount - invoice.amount_paid}
                                                                compact
                                                            />
                                                        </span>
                                                    )}
                                                </div>
                                                {(canFinalize(invoice) || canPay(invoice) || canCancel(invoice)) && (
                                                    <div className="mt-1 flex min-w-0 items-center gap-1.5">
                                                        {canFinalize(invoice) && (
                                                            <Button
                                                                type="button"
                                                                variant="secondary"
                                                                className="min-h-9! min-w-0 px-3! text-xs!"
                                                                icon={BadgeCheck}
                                                                onClick={() => finalize(invoice)}
                                                            >
                                                                {t('invoices.finalize')}
                                                            </Button>
                                                        )}
                                                        {canPay(invoice) && (
                                                            <Button
                                                                type="button"
                                                                variant="secondary"
                                                                className="min-h-9! min-w-0 px-3! text-xs!"
                                                                icon={Banknote}
                                                                onClick={() => pay(invoice)}
                                                            >
                                                                <span className="truncate">
                                                                    {t('board.pay')} ·{' '}
                                                                    <Money
                                                                        value={
                                                                            invoice.total_amount - invoice.amount_paid
                                                                        }
                                                                        compact
                                                                    />
                                                                </span>
                                                            </Button>
                                                        )}
                                                        {canCancel(invoice) && (
                                                            <IconButton
                                                                icon={Ban}
                                                                label={t('invoices.cancel')}
                                                                className="ms-auto size-9!"
                                                                onClick={() => cancel(invoice)}
                                                            />
                                                        )}
                                                    </div>
                                                )}
                                            </article>
                                        </Fragment>
                                    ))}
                                    {slot === column.invoices.length && <DropSlot invoice={dragging!} />}
                                </div>
                            )}

                            {!folded && column.total > column.invoices.length && (
                                <p className="px-2 py-1 text-xs text-muted">
                                    {t('board.more', { shown: column.invoices.length, total: column.total })}
                                </p>
                            )}
                        </section>
                    );
                })}
            </div>

            <FormDialog
                open={paying !== null}
                onClose={() => setPaying(null)}
                title={`${t('payments.record')} · ${paying?.number ?? ''}`}
            >
                {(close) =>
                    paying && (
                        <PaymentForm
                            invoice={{ id: paying.id, balance: paying.total_amount - paying.amount_paid }}
                            methods={payment_methods}
                            today={today}
                            onSuccess={close}
                        />
                    )
                }
            </FormDialog>
        </AppLayout>
    );
}

/** A ghost of the dragged card, dropped into the column where it would land. */
function DropSlot({ invoice }: { invoice: InvoiceRow }) {
    return (
        <div
            aria-hidden
            className="pointer-events-none grid grid-cols-[minmax(0,1fr)] gap-1 rounded-xl border-2 border-dashed border-brand bg-brand-soft/60 p-2.5"
        >
            <div className="flex items-start justify-between gap-2">
                <span className="min-w-0 truncate text-sm font-medium">{invoice.customer_name}</span>
                <span className="text-sm font-semibold whitespace-nowrap">
                    <Money value={invoice.total_amount} compact />
                </span>
            </div>
            <span className="text-xs text-muted">
                <Ltr>{invoice.number}</Ltr>
            </span>
        </div>
    );
}
