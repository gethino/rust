import { Form, router } from '@inertiajs/react';
import { Check, ExternalLink, FileText, Paperclip, Trash2, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { confirmAction } from '@/components/ConfirmDialog';
import { SuggestInput } from '@/components/Combobox';
import { AnchorButton, Button, Card, Field, Input, LinkButton, MoneyInput, Textarea } from '@/components/ui';
import ActivityToggle from '@/components/ActivityToggle';
import type { ActivityRow } from '@/components/ActivityList';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { decimalInput, moneyInput } from '@/lib/money';
import type { ExpenseDetail } from '@/types';

interface Props {
    activity?: ActivityRow[];
    expense: ExpenseDetail | null;
    categories: string[];
    /** Libya date: default and `max` of the date input. */
    today: string;
}

const receiptTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const maxReceiptBytes = 5 * 1024 * 1024;

export default function ExpenseForm({ activity, expense, categories, today }: Props) {
    const { t } = useLocale();

    return (
        <AppLayout
            title={expense ? t('expenses.edit') : t('expenses.new')}
            parent={{ label: t('expenses.title'), href: '/expenses' }}
        >
            <Form
                action={expense ? `/expenses/${expense.id}` : '/expenses'}
                method={expense ? 'put' : 'post'}
                transform={(data) => ({ ...data, amount: decimalInput(String(data.amount ?? '')) })}
            >
                {({ errors, processing, setError, clearErrors }) => (
                    <Card>
                        <div className="grid gap-4">
                            <Field label={t('expenses.name')} error={errors.title}>
                                <Input
                                    name="title"
                                    defaultValue={expense?.title}
                                    maxLength={120}
                                    required
                                    autoFocus={!expense}
                                />
                            </Field>

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={`${t('expenses.amount')} (${t('app.currency')})`} error={errors.amount}>
                                    <MoneyInput
                                        name="amount"
                                        className="tabular-nums"
                                        defaultValue={expense ? moneyInput(expense.amount) : ''}
                                        placeholder="0.000"
                                        required
                                    />
                                </Field>
                                <Field label={t('expenses.date')} error={errors.spent_at}>
                                    <Input
                                        name="spent_at"
                                        type="date"
                                        dir="ltr"
                                        max={today}
                                        defaultValue={expense?.spent_at ?? today}
                                        required
                                    />
                                </Field>
                            </div>

                            <Field label={t('expenses.category')} error={errors.category}>
                                <SuggestInput
                                    name="category"
                                    defaultValue={expense?.category ?? ''}
                                    suggestions={categories}
                                    maxLength={60}
                                    label={t('expenses.category')}
                                />
                            </Field>

                            <Field label={t('expenses.notes')} error={errors.notes}>
                                <Textarea name="notes" maxLength={1000} defaultValue={expense?.notes ?? ''} />
                            </Field>

                            <ReceiptPicker
                                current={expense?.receipt ?? null}
                                error={errors.receipt}
                                onProblem={(problem) => setError('receipt', problem)}
                                onPicked={() => clearErrors('receipt')}
                            />

                            <div className="flex flex-wrap items-center gap-3">
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                                <LinkButton variant="ghost" href="/expenses">
                                    {t('app.cancel')}
                                </LinkButton>
                                {expense && (
                                    <Button
                                        type="button"
                                        variant="danger"
                                        icon={Trash2}
                                        disabled={processing}
                                        className="ms-auto"
                                        onClick={() =>
                                            confirmAction(
                                                t('expenses.delete_confirm'),
                                                () => router.delete(`/expenses/${expense.id}`),
                                                { confirmLabel: t('app.delete'), danger: true },
                                            )
                                        }
                                    >
                                        {t('app.delete')}
                                    </Button>
                                )}
                            </div>
                        </div>
                    </Card>
                )}
            </Form>

            {expense && <ActivityToggle rows={activity} />}
        </AppLayout>
    );
}

/**
 * One optional receipt: the file input always stays in the form so a picked file submits with it;
 * removing the saved receipt sends `remove_receipt=1`, and a newly picked file replaces it either way.
 */
function ReceiptPicker({
    current,
    error,
    onProblem,
    onPicked,
}: {
    current: ExpenseDetail['receipt'];
    error?: string;
    onProblem: (problem: 'receipt_type' | 'receipt_too_big') => void;
    onPicked: () => void;
}) {
    const { t, tMessage } = useLocale();
    const input = useRef<HTMLInputElement>(null);
    const [picked, setPicked] = useState<File | null>(null);
    const [removed, setRemoved] = useState(false);
    const preview = usePreview(picked);

    const clear = () => {
        if (input.current) {
            input.current.value = '';
        }
        setPicked(null);
    };
    const shown = picked
        ? { name: picked.name, image: preview, url: null }
        : current && !removed
          ? { name: t('expenses.receipt'), image: current.kind === 'image' ? current.url : null, url: current.url }
          : null;

    return (
        <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium">{t('expenses.receipt')}</legend>
            {removed && !picked && <input type="hidden" name="remove_receipt" value="1" />}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-line p-3">
                {shown && (
                    <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-canvas dark:bg-white/5">
                        {shown.image ? (
                            <img src={shown.image} alt="" className="size-full object-cover" />
                        ) : (
                            <FileText aria-hidden className="size-8 text-muted" />
                        )}
                    </span>
                )}
                <div className="grid min-w-0 flex-1 basis-60 gap-2">
                    <p className="truncate text-sm text-muted">
                        {shown ? (
                            <bdi className="font-medium text-ink">{shown.name}</bdi>
                        ) : removed ? (
                            t('expenses.receipt_removed')
                        ) : (
                            t('expenses.receipt_hint')
                        )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-line bg-canvas px-4 text-sm font-medium text-ink hover:bg-line/60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand dark:bg-white/[0.07]">
                            <Paperclip aria-hidden className="size-4 shrink-0" />
                            {shown ? t('expenses.receipt_replace') : t('expenses.receipt_attach')}
                            <input
                                ref={input}
                                type="file"
                                name="receipt"
                                accept={receiptTypes.join(',')}
                                className="sr-only"
                                onChange={(event) => {
                                    const file = event.target.files?.[0] ?? null;
                                    const problem = !file
                                        ? null
                                        : !receiptTypes.includes(file.type)
                                          ? 'receipt_type'
                                          : file.size > maxReceiptBytes
                                            ? 'receipt_too_big'
                                            : null;
                                    if (problem) {
                                        clear();
                                        onProblem(problem);
                                    } else {
                                        setPicked(file);
                                        onPicked();
                                    }
                                }}
                            />
                        </label>
                        {shown?.url && (
                            <AnchorButton
                                href={shown.url}
                                target="_blank"
                                rel="noopener"
                                variant="secondary"
                                icon={ExternalLink}
                            >
                                {t('expenses.receipt_view')}
                            </AnchorButton>
                        )}
                        {shown && (
                            <Button
                                type="button"
                                variant="ghost"
                                icon={X}
                                onClick={() => (picked ? clear() : setRemoved(true))}
                            >
                                {t('expenses.receipt_remove')}
                            </Button>
                        )}
                        {removed && !picked && (
                            <Button type="button" variant="ghost" icon={Undo2} onClick={() => setRemoved(false)}>
                                {t('expenses.receipt_undo')}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
            {shown && <p className="text-xs text-muted">{t('expenses.receipt_hint')}</p>}
            {error && <span className="text-sm text-danger-text">{tMessage(error)}</span>}
        </fieldset>
    );
}

/** An object URL to preview a picked image, revoked when the file changes. */
function usePreview(file: File | null) {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!file || !file.type.startsWith('image/')) {
            setUrl(null);
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);

        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);

    return url;
}
