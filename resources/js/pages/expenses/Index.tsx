import { Link, router } from '@inertiajs/react';
import { ChevronLeft, ChevronRight, Paperclip, Pencil, Plus, Wallet } from 'lucide-react';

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
import { Badge, Card, EmptyState, IconAnchor, IconLink, LinkButton, Ltr, Money, Select } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { formatMonth, shiftMonth } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';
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
    can_manage: boolean;
}

export default function ExpensesIndex({ expenses, filters, total, categories, can_manage }: Props) {
    const { t, locale } = useLocale();
    const [layout, setLayout] = useListLayout();
    const order = { sort: filters.sort ?? 'date', dir: filters.dir ?? 'desc' } as const;
    const allTime = filters.month === 'all';
    const href = (changes: Partial<Filters>) => {
        const query = Object.entries({ ...filters, ...changes }).filter(
            (entry): entry is [string, string] => entry[1] !== '' && entry[1] !== null,
        );

        return `/expenses?${new URLSearchParams(query).toString()}`;
    };
    const actions = (expense: ExpenseRow) => (
        <div className="flex justify-end">
            {expense.receipt_url && (
                <IconAnchor
                    icon={Paperclip}
                    label={t('expenses.receipt_view')}
                    href={expense.receipt_url}
                    target="_blank"
                    rel="noopener"
                />
            )}
            {can_manage && <IconLink icon={Pencil} label={t('app.edit')} href={`/expenses/${expense.id}/edit`} />}
        </div>
    );

    return (
        <AppLayout
            title={t('expenses.title')}
            subtitle={t('expenses.subtitle')}
            actions={
                can_manage && (
                    <LinkButton href="/expenses/create" icon={Plus}>
                        {t('expenses.new')}
                    </LinkButton>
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
                                <LinkButton href="/expenses/create" icon={Plus}>
                                    {t('expenses.new')}
                                </LinkButton>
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
                                        <Row key={expense.id} href={can_manage ? `/expenses/${expense.id}/edit` : null}>
                                            <td className={`${td} whitespace-nowrap text-muted`}>
                                                <Ltr>{expense.spent_at}</Ltr>
                                            </td>
                                            <td className={td}>
                                                <Title expense={expense} canManage={can_manage} />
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
                            <ItemCard key={expense.id} href={can_manage ? `/expenses/${expense.id}/edit` : null}>
                                <div className="flex items-start justify-between gap-3">
                                    <div className="grid min-w-0 gap-0.5">
                                        <Title expense={expense} canManage={can_manage} />
                                        <p className="flex items-center gap-1.5 text-xs text-muted">
                                            <Ltr>{expense.spent_at}</Ltr>
                                            {expense.category && <>· {expense.category}</>}
                                            {expense.receipt_url && <Paperclip aria-hidden className="size-3.5" />}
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
        </AppLayout>
    );
}

function Title({ expense, canManage }: { expense: ExpenseRow; canManage: boolean }) {
    return (
        <div className="min-w-0">
            {canManage ? (
                <Link
                    href={`/expenses/${expense.id}/edit`}
                    className="font-semibold break-words text-brand-text hover:underline"
                >
                    {expense.title}
                </Link>
            ) : (
                <p className="font-semibold break-words">{expense.title}</p>
            )}
            {expense.notes && <p className="line-clamp-1 text-xs text-muted">{expense.notes}</p>}
        </div>
    );
}
