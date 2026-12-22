import { Link, router } from '@inertiajs/react';
import {
    CircleCheck,
    CircleCheckBig,
    FolderKanban,
    Hourglass,
    Pencil,
    Plus,
    ReceiptText,
    RotateCcw,
    Trash2,
    TrendingUp,
    Users,
    Wallet,
} from 'lucide-react';
import { type ReactNode, useState } from 'react';

import { ActionMenu } from '@/components/ActionMenu';
import type { ActivityRow } from '@/components/ActivityList';
import ActivityToggle from '@/components/ActivityToggle';
import { confirmAction } from '@/components/ConfirmDialog';
import { ExpenseDialog } from '@/components/ExpenseDialog';
import { InvoiceList } from '@/components/InvoiceList';
import { useListLayout } from '@/components/ListView';
import { type EditableProject, type ProjectCustomer, ProjectDialog } from '@/components/ProjectDialog';
import { Button, Card, EmptyState, LinkButton, Ltr, Money, Stat } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { useUpKey } from '@/lib/up-key';
import { ProjectBadge, ProjectDates } from '@/pages/projects/Index';
import type { ExpenseRow, InvoiceRow, ProjectOption, ProjectStatus } from '@/types';

interface Props {
    activity?: ActivityRow[];
    project: EditableProject & { status: ProjectStatus; customer_name: string | null };
    customers: ProjectCustomer[];
    projects: ProjectOption[];
    categories: string[];
    /** Null when the member may not view invoices. */
    sales: {
        invoiced: number;
        collected: number;
        balance: number;
        quoted: number;
        /** Agreed price less invoiced; null without an agreed price, negative once past it. */
        remaining: number | null;
    } | null;
    /** Null when the member may not view expenses. */
    spent: number | null;
    /** Null when the member may not view profit and loss. */
    profit: { cash: number; accrual: number } | null;
    by_customer: { id: number; name: string; invoiced: number; collected: number }[];
    /** The newest few; the full lists are a filter away. */
    invoices: InvoiceRow[] | null;
    expenses: ExpenseRow[] | null;
    can: { update: boolean; delete: boolean; create_invoice: boolean; create_expense: boolean };
    today: string;
}

export default function ProjectShow({
    activity,
    project,
    customers,
    projects,
    categories,
    sales,
    spent,
    profit,
    by_customer,
    invoices,
    expenses,
    can,
    today,
}: Props) {
    const { t } = useLocale();
    useUpKey('/projects');
    const [layout] = useListLayout();
    const [editing, setEditing] = useState(false);
    const [expense, setExpense] = useState<ExpenseRow | 'new' | null>(null);
    const active = project.status === 'active';
    const completion = `/projects/${project.id}/completion`;
    const invoiceUrl = `/invoices/create?${new URLSearchParams({
        project_id: String(project.id),
        ...(project.customer_id ? { customer_id: String(project.customer_id) } : {}),
    }).toString()}`;

    return (
        <AppLayout
            title={project.name}
            subtitle={project.customer_name ?? undefined}
            parent={{ label: t('projects.title'), href: '/projects' }}
            icon={FolderKanban}
            actions={
                <>
                    {active && can.create_expense && (
                        <Button variant="secondary" icon={Plus} onClick={() => setExpense('new')}>
                            {t('expenses.new')}
                        </Button>
                    )}
                    {active && can.create_invoice && (
                        <LinkButton href={invoiceUrl} icon={Plus}>
                            {t('invoices.new')}
                        </LinkButton>
                    )}
                    <ActionMenu
                        items={[
                            ...(can.update
                                ? [
                                      { label: t('app.edit'), icon: Pencil, onSelect: () => setEditing(true) },
                                      active
                                          ? {
                                                label: t('projects.complete'),
                                                icon: CircleCheckBig,
                                                onSelect: () => router.post(completion, {}, { preserveScroll: true }),
                                            }
                                          : {
                                                label: t('projects.reopen'),
                                                icon: RotateCcw,
                                                onSelect: () => router.delete(completion, { preserveScroll: true }),
                                            },
                                  ]
                                : []),
                            ...(can.delete
                                ? [
                                      {
                                          label: t('app.delete'),
                                          icon: Trash2,
                                          danger: true,
                                          onSelect: () =>
                                              confirmAction(
                                                  t('projects.delete_confirm', { name: project.name }),
                                                  () => router.delete(`/projects/${project.id}`),
                                                  { confirmLabel: t('app.delete'), danger: true },
                                              ),
                                      },
                                  ]
                                : []),
                        ]}
                    />
                </>
            }
        >
            {(sales || spent !== null) && (
                <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                    {sales && (
                        <>
                            <Stat icon={ReceiptText} tone="info" label={t('projects.invoiced')}>
                                <Figure value={sales.invoiced} />
                            </Stat>
                            <Stat icon={CircleCheck} tone="brand" label={t('projects.collected')}>
                                <Figure value={sales.collected} />
                            </Stat>
                            <Stat icon={Hourglass} tone="warning" label={t('projects.balance')}>
                                <Figure value={sales.balance} />
                            </Stat>
                        </>
                    )}
                    {spent !== null && (
                        <Stat icon={Wallet} tone="danger" label={t('projects.expenses')}>
                            <Figure value={spent} />
                        </Stat>
                    )}
                </div>
            )}

            <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-2">
                <Card
                    title={t('projects.details')}
                    icon={FolderKanban}
                    actions={<ProjectBadge status={project.status} />}
                >
                    <dl className="grid gap-3 text-sm">
                        <Line label={t('projects.dates')}>
                            <ProjectDates project={project} />
                        </Line>
                        {project.agreed_price !== null && (
                            <Line label={t('projects.agreed_price')}>
                                <Money value={project.agreed_price} compact />
                            </Line>
                        )}
                        {sales?.remaining != null && (
                            <Line label={t(sales.remaining < 0 ? 'projects.over' : 'projects.remaining')}>
                                <Money value={Math.abs(sales.remaining)} compact />
                            </Line>
                        )}
                        {sales && sales.quoted > 0 && (
                            <Line label={t('projects.quoted')}>
                                <Money value={sales.quoted} compact />
                            </Line>
                        )}
                    </dl>
                    {project.description && (
                        <p className="mt-4 border-t border-line pt-4 text-sm break-words whitespace-pre-line">
                            {project.description}
                        </p>
                    )}
                </Card>

                <div className="grid gap-4 sm:gap-6">
                    {profit && (
                        <Card title={t('projects.profit')} icon={TrendingUp}>
                            <dl className="grid gap-3 text-sm">
                                <Line label={t('projects.profit_cash')}>
                                    <Profit value={profit.cash} />
                                </Line>
                                <Line label={t('projects.profit_accrual')}>
                                    <Profit value={profit.accrual} />
                                </Line>
                            </dl>
                        </Card>
                    )}

                    {by_customer.length > 1 && (
                        <Card title={t('projects.by_customer')} icon={Users}>
                            <ul className="grid gap-3 text-sm">
                                {by_customer.map((customer) => (
                                    <li key={customer.id} className="flex items-start justify-between gap-3">
                                        <span className="min-w-0 font-medium break-words">{customer.name}</span>
                                        <span className="shrink-0 text-end">
                                            <span className="block font-semibold">
                                                <Money value={customer.invoiced} compact />
                                            </span>
                                            <span className="block text-xs text-muted">
                                                {t('projects.collected')}: <Money value={customer.collected} compact />
                                            </span>
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </Card>
                    )}
                </div>
            </div>

            {invoices && (
                <Card
                    title={t('invoices.title')}
                    icon={ReceiptText}
                    flush
                    actions={invoices.length > 0 && <ViewAll href={`/invoices?project=${project.id}`} />}
                >
                    {invoices.length === 0 ? (
                        <EmptyState icon={ReceiptText}>{t('projects.no_invoices')}</EmptyState>
                    ) : (
                        <InvoiceList invoices={invoices} layout={layout} showStatus />
                    )}
                </Card>
            )}

            {expenses && (
                <Card
                    title={t('expenses.title')}
                    icon={Wallet}
                    actions={expenses.length > 0 && <ViewAll href={`/expenses?month=all&project=${project.id}`} />}
                >
                    {expenses.length === 0 ? (
                        <EmptyState icon={Wallet}>{t('projects.no_expenses')}</EmptyState>
                    ) : (
                        <ul className="-my-3 divide-y divide-line">
                            {expenses.map((row) => (
                                <ExpenseLine
                                    key={row.id}
                                    expense={row}
                                    onEdit={can.create_expense ? () => setExpense(row) : undefined}
                                />
                            ))}
                        </ul>
                    )}
                </Card>
            )}

            <ActivityToggle rows={activity} />
            <ProjectDialog open={editing} project={project} customers={customers} onClose={() => setEditing(false)} />
            <ExpenseDialog
                expense={expense}
                categories={categories}
                projects={projects}
                projectId={project.id}
                today={today}
                onClose={() => setExpense(null)}
            />
        </AppLayout>
    );
}

function Figure({ value }: { value: number }) {
    return <Money value={value} compact currencyClassName="text-sm font-semibold" />;
}

function Profit({ value }: { value: number }) {
    return (
        <span className={value < 0 ? 'text-danger-text' : 'text-brand-text'}>
            <Money value={value} compact />
        </span>
    );
}

function Line({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="flex items-center justify-between gap-3">
            <dt className="text-muted">{label}</dt>
            <dd className="text-end font-semibold">{children}</dd>
        </div>
    );
}

function ViewAll({ href }: { href: string }) {
    const { t } = useLocale();

    return (
        <Link href={href} className="text-sm font-medium text-brand-text hover:underline">
            {t('projects.view_all')}
        </Link>
    );
}

function ExpenseLine({ expense, onEdit }: { expense: ExpenseRow; onEdit?: () => void }) {
    const body = (
        <>
            <span className="min-w-0">
                <span className="block font-semibold break-words">{expense.title}</span>
                <span className="block text-xs text-muted">
                    <Ltr>{expense.spent_at}</Ltr>
                    {expense.category && ` · ${expense.category}`}
                </span>
            </span>
            <span className="shrink-0 font-semibold">
                <Money value={expense.amount} compact />
            </span>
        </>
    );
    const row = 'flex w-full items-center justify-between gap-3 py-3 text-start text-sm';

    return (
        <li>
            {onEdit ? (
                <button type="button" onClick={onEdit} className={`${row} hover:text-brand-text`}>
                    {body}
                </button>
            ) : (
                <div className={row}>{body}</div>
            )}
        </li>
    );
}
