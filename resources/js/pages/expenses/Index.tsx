import { Form, router } from '@inertiajs/react';
import { Check, ChevronLeft, ChevronRight, Paperclip, Pencil, Plus, Trash2, Wallet } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { SuggestInput } from '@/components/Combobox';
import ActivityToggle from '@/components/ActivityToggle';
import { confirmAction } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { ReceiptPicker } from '@/components/ReceiptPicker';

import {
    ItemCard,
    LayoutSwitch,
    ListView,
    Row,
    SortSelect,
    SortTh,
    td,
    th,
    useListLayout,
} from '@/components/ListView';
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { StepLink } from '@/components/PeriodPicker';
import {
    Badge,
    Button,
    Card,
    EmptyState,
    Field,
    IconAnchor,
    IconButton,
    Input,
    Ltr,
    Money,
    MoneyInput,
    Select,
    Textarea,
} from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { formatMonth, shiftMonth } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
import { decimalInput, moneyInput } from '@/lib/money';
import type { ExpenseRow, Paginator } from '@/types';

interface Filters {
    /** `YYYY-MM` or `'all'`. */
    month: string;
    category: string;
    q: string;
    sort: string | null;
    dir: 'asc' | 'desc' | null;
}

interface Props {
    expenses: Paginator<ExpenseRow>;
    /** Echo of the resolved query; '' means no filter. */
    filters: Filters;
    /** Sum of every expense matching the filters, across all pages. */
    total: number;
    /** Distinct categories this company used, sorted. */
    categories: string[];
    /** Libya date: default and `max` of the date input. */
    today: string;
    can_manage: boolean;
}

export default function ExpensesIndex({ expenses, filters, total, categories, today, can_manage }: Props) {
    const { t, locale } = useLocale();
    const [layout, setLayout] = useListLayout();
    const order = { sort: filters.sort ?? 'date', dir: filters.dir ?? 'desc' } as const;
    const [editing, setEditing] = useState<ExpenseRow | 'new' | null>(null);
    const [viewing, setViewing] = useState<ExpenseRow | null>(null);
    const open = (expense: ExpenseRow) => () => setViewing(expense);

    // A search hit links here with `?expense=<id>`: open that expense, then drop the param so a refresh doesn't reopen it.
    useEffect(() => {
        const url = new URL(window.location.href);
        const id = url.searchParams.get('expense');
        if (id === null) {
            return;
        }

        setViewing(expenses.data.find((expense) => String(expense.id) === id) ?? null);
        url.searchParams.delete('expense');
        window.history.replaceState(window.history.state, '', url);
    }, [expenses.data]);
    const allTime = filters.month === 'all';
    const href = (changes: Partial<Filters>) => {
        const query = Object.entries({ ...filters, ...changes }).filter(
            (entry): entry is [string, string] => entry[1] !== '' && entry[1] !== null,
        );

        return `/expenses?${new URLSearchParams(query).toString()}`;
    };
    const actions = (expense: ExpenseRow) => (
        <div className="flex justify-end">
            {expense.receipt && (
                <IconAnchor
                    icon={Paperclip}
                    label={t('expenses.receipt_view')}
                    href={expense.receipt.url}
                    target="_blank"
                    rel="noopener"
                />
            )}
            {can_manage && <IconButton icon={Pencil} label={t('app.edit')} onClick={() => setEditing(expense)} />}
        </div>
    );

    return (
        <AppLayout
            title={t('expenses.title')}
            subtitle={t('expenses.subtitle')}
            actions={
                can_manage && (
                    <Button icon={Plus} onClick={() => setEditing('new')}>
                        {t('expenses.new')}
                    </Button>
                )
            }
        >
            <Card>
                <div className="flex flex-wrap items-center justify-between gap-4">
                    {allTime ? (
                        <p className="text-lg font-semibold">{t('expenses.all_time')}</p>
                    ) : (
                        <div className="flex min-w-0 flex-1 items-center gap-1 sm:flex-none">
                            <StepLink
                                href={href({ month: shiftMonth(filters.month, -1) })}
                                label={t('period.previous_month')}
                                icon={ChevronRight}
                            />
                            <p className="min-w-0 flex-1 text-center text-lg font-semibold sm:w-48 sm:flex-none">
                                {formatMonth(filters.month, locale, 'with-year')}
                            </p>
                            <StepLink
                                href={href({ month: shiftMonth(filters.month, 1) })}
                                label={t('period.next_month')}
                                icon={ChevronLeft}
                            />
                        </div>
                    )}
                    <div className="text-end">
                        <p className="text-sm text-muted">
                            {t('expenses.total')} · {t('expenses.count', { count: expenses.total })}
                        </p>
                        <p className="text-2xl font-bold sm:text-3xl">
                            <Money value={total} compact currencyClassName="text-base font-semibold" />
                        </p>
                    </div>
                </div>
            </Card>

            <Card flush>
                <ListToolbar
                    action="/expenses"
                    query={filters.q}
                    placeholder={t('expenses.search')}
                    keep={{
                        month: filters.month,
                        ...(filters.category ? { category: filters.category } : {}),
                        ...(filters.sort ? { sort: order.sort, dir: order.dir } : {}),
                    }}
                    tabs={[
                        {
                            label: t('period.month'),
                            href: href({ month: allTime ? '' : filters.month }),
                            active: !allTime,
                        },
                        { label: t('expenses.all_time'), href: href({ month: 'all' }), active: allTime },
                    ]}
                >
                    {(categories.length > 0 || filters.category) && (
                        <div className="min-w-0 flex-1 basis-40 sm:w-52 sm:flex-none">
                            <Select
                                aria-label={t('expenses.category')}
                                value={filters.category}
                                onChange={(event) =>
                                    router.get(href({ category: event.target.value }), {}, { preserveScroll: true })
                                }
                            >
                                <option value="">{t('expenses.all_categories')}</option>
                                {categories.map((category) => (
                                    <option key={category} value={category}>
                                        {category}
                                    </option>
                                ))}
                            </Select>
                        </div>
                    )}
                    <SortSelect
                        cards={layout === 'cards'}
                        order={order}
                        fields={[
                            { field: 'date', label: t('expenses.date') },
                            { field: 'name', label: t('expenses.name') },
                            { field: 'category', label: t('expenses.category') },
                            { field: 'amount', label: t('expenses.amount') },
                        ]}
                    />
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {expenses.data.length === 0 ? (
                    <EmptyState
                        icon={Wallet}
                        action={
                            !filters.q &&
                            !filters.category &&
                            can_manage && (
                                <Button icon={Plus} onClick={() => setEditing('new')}>
                                    {t('expenses.new')}
                                </Button>
                            )
                        }
                    >
                        {filters.q || filters.category ? t('app.no_results') : t('expenses.empty')}
                    </EmptyState>
                ) : (
                    <ListView
                        layout={layout}
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <SortTh field="date" order={order} className="w-px">
                                            {t('expenses.date')}
                                        </SortTh>
                                        <SortTh field="name" order={order}>
                                            {t('expenses.name')}
                                        </SortTh>
                                        <SortTh field="category" order={order} className="w-px">
                                            {t('expenses.category')}
                                        </SortTh>
                                        <SortTh field="amount" order={order} className="w-px text-end">
                                            {t('expenses.amount')}
                                        </SortTh>
                                        <th className={th}>
                                            <span className="sr-only">{t('app.actions')}</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {expenses.data.map((expense) => (
                                        <Row key={expense.id} onOpen={open(expense)}>
                                            <td className={`${td} whitespace-nowrap text-muted`}>
                                                <Ltr>{expense.spent_at}</Ltr>
                                            </td>
                                            <td className={td}>
                                                <Title expense={expense} />
                                            </td>
                                            <td className={`${td} w-px`}>
                                                {expense.category ? (
                                                    <Badge>{expense.category}</Badge>
                                                ) : (
                                                    <span className="text-muted">—</span>
                                                )}
                                            </td>
                                            <td className={`${td} text-end font-semibold whitespace-nowrap`}>
                                                <Money value={expense.amount} compact />
                                            </td>
                                            <td className={`${td} w-0 py-1`}>{actions(expense)}</td>
                                        </Row>
                                    ))}
                                </tbody>
                            </table>
                        }
                        cards={expenses.data.map((expense) => (
                            <ItemCard key={expense.id} onOpen={open(expense)}>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="grid min-w-0 gap-0.5">
                                        <Title expense={expense} />
                                        <p className="flex items-center gap-1.5 text-xs text-muted">
                                            <Ltr>{expense.spent_at}</Ltr>
                                            {expense.category && <>· {expense.category}</>}
                                            {expense.receipt && <Paperclip aria-hidden className="size-3.5" />}
                                        </p>
                                    </div>
                                    <p className="shrink-0 font-bold">
                                        <Money value={expense.amount} compact />
                                    </p>
                                </div>
                            </ItemCard>
                        ))}
                    />
                )}

                <Pagination page={expenses} />
            </Card>

            <ExpenseView
                expense={viewing}
                onClose={() => setViewing(null)}
                onEdit={can_manage ? (expense) => setEditing(expense) : undefined}
            />
            <ExpenseDialog expense={editing} categories={categories} today={today} onClose={() => setEditing(null)} />
        </AppLayout>
    );
}

function ExpenseView({
    expense,
    onClose,
    onEdit,
}: {
    expense: ExpenseRow | null;
    onClose: () => void;
    onEdit?: (expense: ExpenseRow) => void;
}) {
    const { t } = useLocale();
    const shown = useRef(expense);
    shown.current = expense ?? shown.current;
    const current = shown.current;

    return (
        <FormDialog open={expense !== null} onClose={onClose} title={t('expenses.view')}>
            {(close) =>
                current && (
                    <div className="grid gap-4">
                        <dl className="grid gap-3 text-sm">
                            <div className="grid gap-0.5">
                                <dt className="text-muted">{t('expenses.name')}</dt>
                                <dd className="font-semibold break-words">{current.title}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="text-muted">{t('expenses.amount')}</dt>
                                <dd className="text-lg font-bold">
                                    <Money value={current.amount} compact />
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="text-muted">{t('expenses.date')}</dt>
                                <dd className="font-medium">
                                    <Ltr>{current.spent_at}</Ltr>
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3">
                                <dt className="text-muted">{t('expenses.category')}</dt>
                                <dd>{current.category ? <Badge>{current.category}</Badge> : '—'}</dd>
                            </div>
                            {current.notes && (
                                <div className="grid gap-0.5">
                                    <dt className="text-muted">{t('expenses.notes')}</dt>
                                    <dd className="break-words whitespace-pre-line">{current.notes}</dd>
                                </div>
                            )}
                        </dl>

                        {current.receipt && (
                            <a href={current.receipt.url} target="_blank" rel="noopener" className="grid gap-2">
                                {current.receipt.kind === 'image' && (
                                    <img
                                        src={current.receipt.url}
                                        alt={t('expenses.receipt')}
                                        className="max-h-64 w-full rounded-xl border border-line object-contain"
                                    />
                                )}
                                <span className="inline-flex items-center gap-2 text-sm font-medium text-brand-text hover:underline">
                                    <Paperclip aria-hidden className="size-4" />
                                    {t('expenses.receipt_view')}
                                </span>
                            </a>
                        )}

                        <ActivityToggle key={current.id} url={`/expenses/${current.id}/activity`} />

                        <div className="flex justify-end gap-2 border-t border-line pt-4">
                            <Button type="button" variant="ghost" onClick={close}>
                                {t('app.close')}
                            </Button>
                            {onEdit && (
                                <Button
                                    type="button"
                                    icon={Pencil}
                                    onClick={() => {
                                        onEdit(current);
                                        close();
                                    }}
                                >
                                    {t('app.edit')}
                                </Button>
                            )}
                        </div>
                    </div>
                )
            }
        </FormDialog>
    );
}

function Title({ expense }: { expense: ExpenseRow }) {
    return (
        <div className="min-w-0">
            <p className="font-semibold break-words">{expense.title}</p>
            {expense.notes && <p className="line-clamp-1 text-xs text-muted">{expense.notes}</p>}
        </div>
    );
}

function ExpenseDialog({
    expense,
    categories,
    today,
    onClose,
}: {
    expense: ExpenseRow | 'new' | null;
    categories: string[];
    today: string;
    onClose: () => void;
}) {
    const { t } = useLocale();
    const existing = typeof expense === 'object' ? expense : null;

    return (
        <FormDialog open={expense !== null} onClose={onClose} title={existing ? t('expenses.edit') : t('expenses.new')}>
            {(close) => (
                <Form
                    action={existing ? `/expenses/${existing.id}` : '/expenses'}
                    method={existing ? 'put' : 'post'}
                    transform={(data) => ({ ...data, amount: decimalInput(String(data.amount ?? '')) })}
                    onSuccess={close}
                >
                    {({ errors, processing, setError, clearErrors }) => (
                        <div className="grid gap-4">
                            <Field label={t('expenses.name')} error={errors.title}>
                                <Input name="title" defaultValue={existing?.title} maxLength={120} required autoFocus />
                            </Field>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={`${t('expenses.amount')} (${t('app.currency')})`} error={errors.amount}>
                                    <MoneyInput
                                        name="amount"
                                        className="tabular-nums"
                                        defaultValue={existing ? moneyInput(existing.amount, true) : ''}
                                        placeholder="0"
                                        required
                                    />
                                </Field>
                                <Field label={t('expenses.date')} error={errors.spent_at}>
                                    <Input
                                        name="spent_at"
                                        type="date"
                                        dir="ltr"
                                        max={today}
                                        defaultValue={existing?.spent_at ?? today}
                                        required
                                    />
                                </Field>
                            </div>

                            <Field label={t('expenses.category')} error={errors.category}>
                                <SuggestInput
                                    name="category"
                                    defaultValue={existing?.category ?? ''}
                                    suggestions={categories}
                                    maxLength={60}
                                    label={t('expenses.category')}
                                />
                            </Field>

                            <Field label={t('expenses.notes')} error={errors.notes}>
                                <Textarea name="notes" maxLength={1000} defaultValue={existing?.notes ?? ''} />
                            </Field>

                            <ReceiptPicker
                                current={existing?.receipt ?? null}
                                error={errors.receipt}
                                onProblem={(problem) => setError('receipt', problem)}
                                onPicked={() => clearErrors('receipt')}
                            />

                            <div className="flex flex-wrap items-center gap-3">
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                                <Button type="button" variant="ghost" onClick={close}>
                                    {t('app.cancel')}
                                </Button>
                                {existing && (
                                    <Button
                                        type="button"
                                        variant="danger"
                                        icon={Trash2}
                                        disabled={processing}
                                        className="ms-auto"
                                        onClick={() =>
                                            confirmAction(
                                                t('expenses.delete_confirm'),
                                                () => router.delete(`/expenses/${existing.id}`, { onSuccess: close }),
                                                { confirmLabel: t('app.delete'), danger: true },
                                            )
                                        }
                                    >
                                        {t('app.delete')}
                                    </Button>
                                )}
                            </div>
                        </div>
                    )}
                </Form>
            )}
        </FormDialog>
    );
}
