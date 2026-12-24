import { Form } from '@inertiajs/react';
import { Check, UserRound, X } from 'lucide-react';
import { useState } from 'react';

import { Combobox, searchable } from '@/components/Combobox';
import { FormDialog } from '@/components/FormDialog';
import { Button, Field, IconButton, Input, MoneyInput, Textarea } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { decimalInput, moneyInput } from '@/lib/money';

export interface ProjectCustomer {
    id: number;
    name: string;
    company_name: string | null;
    phone: string;
}

export interface EditableProject {
    id: number;
    name: string;
    customer_id: number | null;
    starts_on: string | null;
    ends_on: string | null;
    description: string | null;
    agreed_price: number | null;
}

/** Adds a project, or edits `project`, in a dialog. */
export function ProjectDialog({
    open,
    project,
    customers,
    onClose,
}: {
    open: boolean;
    project: EditableProject | null;
    customers: ProjectCustomer[];
    onClose: () => void;
}) {
    const { t } = useLocale();

    return (
        <FormDialog open={open} onClose={onClose} title={project ? t('projects.edit') : t('projects.new')}>
            {(close) => (
                <Form
                    action={project ? `/projects/${project.id}` : '/projects'}
                    method={project ? 'put' : 'post'}
                    transform={(data) => ({
                        ...data,
                        agreed_price: String(data.agreed_price ?? '').trim()
                            ? decimalInput(String(data.agreed_price))
                            : null,
                    })}
                    options={{ preserveScroll: true }}
                    onSuccess={close}
                    noValidate
                >
                    {({ errors, processing }) => (
                        <div className="grid gap-4">
                            <Field label={t('projects.name')} error={errors.name} tour="project.name">
                                <Input
                                    name="name"
                                    defaultValue={project?.name}
                                    placeholder={t('projects.name_hint')}
                                    maxLength={120}
                                    required
                                    autoFocus
                                />
                            </Field>

                            <CustomerField
                                customers={customers}
                                defaultValue={project?.customer_id ?? null}
                                error={errors.customer_id}
                            />

                            <div className="grid gap-4 sm:grid-cols-2">
                                <Field label={t('projects.starts_on')} error={errors.starts_on}>
                                    <Input
                                        name="starts_on"
                                        type="date"
                                        dir="ltr"
                                        defaultValue={project?.starts_on ?? ''}
                                    />
                                </Field>
                                <Field label={t('projects.ends_on')} error={errors.ends_on}>
                                    <Input name="ends_on" type="date" dir="ltr" defaultValue={project?.ends_on ?? ''} />
                                </Field>
                            </div>

                            <div data-tour="project.price" className="grid gap-1.5">
                                <Field
                                    label={`${t('projects.agreed_price')} (${t('app.currency')})`}
                                    error={errors.agreed_price}
                                >
                                    <MoneyInput
                                        name="agreed_price"
                                        className="tabular-nums"
                                        defaultValue={
                                            project?.agreed_price ? moneyInput(project.agreed_price, true) : ''
                                        }
                                    />
                                </Field>
                                <p className="text-xs text-muted">{t('projects.agreed_price_hint')}</p>
                            </div>

                            <Field label={t('projects.description')} error={errors.description}>
                                <Textarea
                                    name="description"
                                    maxLength={2000}
                                    defaultValue={project?.description ?? ''}
                                />
                            </Field>

                            <div className="flex items-center gap-3">
                                <Button icon={Check} disabled={processing} data-tour="project.save">
                                    {t('app.save')}
                                </Button>
                                <Button type="button" variant="ghost" onClick={close}>
                                    {t('app.cancel')}
                                </Button>
                            </div>
                        </div>
                    )}
                </Form>
            )}
        </FormDialog>
    );
}

/** The optional main customer, searched like the invoice form's and cleared with the ×. */
function CustomerField({
    customers,
    defaultValue,
    error,
}: {
    customers: ProjectCustomer[];
    defaultValue: number | null;
    error?: string;
}) {
    const { t, tMessage } = useLocale();
    const [id, setId] = useState(defaultValue);
    const customer = customers.find((option) => option.id === id);

    return (
        <div data-tour="project.customer" className="grid gap-1.5">
            <span className="text-[13px] font-medium">{t('projects.customer')}</span>
            <input type="hidden" name="customer_id" value={id ?? ''} />
            <div className="flex items-center gap-1">
                <div className="min-w-0 flex-1">
                    <Combobox
                        compact
                        items={customers}
                        matches={(option, term) =>
                            searchable(`${option.name} ${option.company_name ?? ''}`).includes(term) ||
                            option.phone.includes(term.replace(/^0/, ''))
                        }
                        itemKey={(option) => option.id}
                        renderItem={(option) => (
                            <span className="min-w-0">
                                <span className="block truncate font-medium">{option.name}</span>
                                {option.company_name && (
                                    <span className="block truncate text-xs text-muted">{option.company_name}</span>
                                )}
                            </span>
                        )}
                        onSelect={(option) => setId(option.id)}
                        selectedText={customer?.name}
                        icon={UserRound}
                        label={t('projects.customer')}
                        placeholder={t('invoices.choose_customer')}
                        empty={t('app.no_results')}
                        invalid={Boolean(error)}
                    />
                </div>
                {customer && (
                    <IconButton type="button" icon={X} label={t('projects.no_customer')} onClick={() => setId(null)} />
                )}
            </div>
            {error && <span className="text-sm text-danger-text">{tMessage(error)}</span>}
            <p className="text-xs text-muted">{t('projects.customer_hint')}</p>
        </div>
    );
}
