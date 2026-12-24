import { Form, router } from '@inertiajs/react';
import { Check, Trash2 } from 'lucide-react';

import { SuggestInput } from '@/components/Combobox';
import { confirmAction } from '@/components/ConfirmDialog';
import { FormDialog } from '@/components/FormDialog';
import { ProjectField } from '@/components/ProjectField';
import { ReceiptPicker } from '@/components/ReceiptPicker';
import { Button, Field, Input, MoneyInput, Textarea } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { decimalInput, moneyInput } from '@/lib/money';
import type { ExpenseRow, ProjectOption } from '@/types';

/** Records an expense, or edits `expense`, in a dialog; a new one starts in the project `projectId`. */
export function ExpenseDialog({
    expense,
    categories,
    projects,
    projectId = null,
    today,
    onClose,
}: {
    expense: ExpenseRow | 'new' | null;
    categories: string[];
    projects: ProjectOption[];
    projectId?: number | null;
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

                            <div data-tour="expense.amount" className="grid gap-4 sm:grid-cols-2">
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

                            <Field label={t('expenses.category')} error={errors.category} tour="expense.category">
                                <SuggestInput
                                    name="category"
                                    defaultValue={existing?.category ?? ''}
                                    suggestions={categories}
                                    maxLength={60}
                                    label={t('expenses.category')}
                                />
                            </Field>

                            <ProjectField
                                name="project_id"
                                projects={projects}
                                current={existing?.project_id ?? null}
                                defaultValue={existing ? existing.project_id : projectId}
                                error={errors.project_id}
                            />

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
                                <Button icon={Check} disabled={processing} data-tour="expense.save">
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
