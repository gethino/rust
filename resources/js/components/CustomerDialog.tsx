import { Form } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { useState } from 'react';

import { SuggestInput } from '@/components/Combobox';
import { FormDialog } from '@/components/FormDialog';
import { Button, Field, Input, NameInput, PhoneInput, Textarea } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { Customer, CustomerKind } from '@/types';

const kinds: CustomerKind[] = ['person', 'company', 'person_in_company'];
const optionalFieldsKey = 'customers.optional-fields';

/** Whether email and address are shown is remembered per browser. */
function useOptionalFields(): [boolean, () => void] {
    const [shown, setShown] = useState(() => {
        try {
            return localStorage.getItem(optionalFieldsKey) === 'shown';
        } catch {
            return false;
        }
    });

    const toggle = () => {
        setShown(!shown);
        try {
            localStorage.setItem(optionalFieldsKey, shown ? 'hidden' : 'shown');
        } catch {
            // Storage can be unavailable (private mode); the toggle still works for this visit.
        }
    };

    return [shown, toggle];
}

/**
 * Adds a customer, or edits `customer`, in a dialog. A new customer is flashed back as `customer` so the page that
 * opened the dialog can pick it.
 */
export function CustomerDialog({
    open,
    customer,
    companies = [],
    name,
    onClose,
}: {
    open: boolean;
    customer: Customer | null;
    companies?: string[];
    /** What a new customer's name starts as. */
    name?: string;
    onClose: () => void;
}) {
    const { t } = useLocale();

    return (
        <FormDialog open={open} onClose={onClose} title={customer ? t('customers.edit') : t('customers.new')}>
            {(close) => <CustomerFields customer={customer} companies={companies} name={name} close={close} />}
        </FormDialog>
    );
}

function CustomerFields({
    customer,
    companies,
    name,
    close,
}: {
    customer: Customer | null;
    companies: string[];
    name?: string;
    close: () => void;
}) {
    const { t } = useLocale();
    const [kind, setKind] = useState<CustomerKind>(customer?.kind ?? 'person');
    const [optionalShown, toggleOptional] = useOptionalFields();

    return (
        <Form
            action={customer ? `/customers/${customer.id}` : '/customers'}
            method={customer ? 'put' : 'post'}
            options={{ preserveState: true, preserveScroll: true }}
            onSuccess={close}
            noValidate
            className="grid gap-4"
        >
            {({ errors, processing }) => {
                const showOptional = optionalShown || Boolean(errors.email || errors.address || errors.location);

                return (
                    <div className="grid gap-4">
                        <fieldset data-tour="customer.kind" className="grid gap-1.5">
                            <legend className="mb-1.5 text-sm font-medium">{t('customers.kind')}</legend>
                            <div className="grid grid-cols-3 gap-1 rounded-[10px] border border-line bg-canvas p-0.5 dark:bg-white/5">
                                {kinds.map((option) => (
                                    <label
                                        key={option}
                                        className={`flex min-h-11 cursor-pointer items-center justify-center rounded-lg px-2 text-center text-sm font-medium has-focus-visible:outline-2 has-focus-visible:outline-brand ${kind === option ? 'bg-surface text-brand-text shadow-sm' : 'text-muted'}`}
                                    >
                                        <input
                                            type="radio"
                                            name="kind"
                                            value={option}
                                            checked={kind === option}
                                            onChange={() => setKind(option)}
                                            className="sr-only"
                                        />
                                        {t(`customers.kind.${option}`)}
                                    </label>
                                ))}
                            </div>
                        </fieldset>

                        {kind === 'person_in_company' && (
                            <Field label={t('customers.company_name')} error={errors.company_name}>
                                <SuggestInput
                                    name="company_name"
                                    defaultValue={customer?.company_name ?? ''}
                                    suggestions={companies}
                                    maxLength={255}
                                    label={t('customers.company_name')}
                                    placeholder={t('customers.company_hint')}
                                    caseNames
                                />
                            </Field>
                        )}

                        <Field
                            label={
                                kind === 'company'
                                    ? t('customers.company_name')
                                    : kind === 'person_in_company'
                                      ? t('customers.contact_name')
                                      : t('customers.name')
                            }
                            error={errors.name}
                            tour="customer.name"
                        >
                            <NameInput
                                name="name"
                                defaultValue={customer?.name ?? name}
                                placeholder={
                                    kind === 'person_in_company'
                                        ? t('customers.contact_hint')
                                        : kind === 'company'
                                          ? t('customers.company_hint')
                                          : t('customers.name_hint')
                                }
                                required
                                autoFocus
                            />
                        </Field>

                        <Field label={t('customers.phone')} error={errors.phone} tour="customer.phone">
                            <PhoneInput
                                name="phone"
                                defaultValue={customer?.phone}
                                placeholder={t('customers.phone_hint')}
                                required
                            />
                        </Field>

                        <button
                            type="button"
                            onClick={toggleOptional}
                            data-tour="customer.optional"
                            aria-expanded={showOptional}
                            className="min-h-11 justify-self-start text-sm font-medium text-brand-text"
                        >
                            {showOptional ? t('customers.hide_optional') : t('customers.show_optional')}
                        </button>

                        {/* Hidden, not removed, so a save never clears values the user can't see. */}
                        <div className={showOptional ? 'grid gap-4' : 'hidden'}>
                            <Field label={t('customers.email')} error={errors.email}>
                                <Input
                                    name="email"
                                    type="email"
                                    dir="ltr"
                                    autoComplete="email"
                                    defaultValue={customer?.email ?? ''}
                                />
                            </Field>
                            <Field label={t('customers.address')} error={errors.address}>
                                <Textarea name="address" defaultValue={customer?.address ?? ''} />
                            </Field>
                            <Field label={t('customers.location')} error={errors.location}>
                                <Input
                                    name="location"
                                    dir="ltr"
                                    defaultValue={customer?.location ?? ''}
                                    placeholder={t('customers.location_hint')}
                                    maxLength={2000}
                                />
                            </Field>
                        </div>

                        <div className="flex items-center gap-3">
                            <Button icon={Check} disabled={processing} data-tour="customer.save">
                                {t('app.save')}
                            </Button>
                            <Button type="button" variant="ghost" onClick={close}>
                                {t('app.cancel')}
                            </Button>
                        </div>
                    </div>
                );
            }}
        </Form>
    );
}
