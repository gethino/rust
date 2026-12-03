import { Form } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { useState } from 'react';

import { Button, Card, Field, Input, LinkButton, Textarea } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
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

export default function CustomerForm({ customer }: { customer: Customer | null }) {
    const { t } = useLocale();
    const [kind, setKind] = useState<CustomerKind>(customer?.kind ?? 'person');
    const [optionalShown, toggleOptional] = useOptionalFields();

    return (
        <AppLayout
            title={customer ? t('customers.edit') : t('customers.new')}
            parent={{ label: t('customers.title'), href: '/customers' }}
        >
            <Form
                action={customer ? `/customers/${customer.id}` : '/customers'}
                method={customer ? 'put' : 'post'}
                noValidate
                className="grid gap-4"
            >
                {({ errors, processing }) => {
                    const showOptional = optionalShown || Boolean(errors.email || errors.address);

                    return (
                        <Card>
                            <div className="grid gap-4">
                                <fieldset className="grid gap-1.5">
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
                                        <Input
                                            name="company_name"
                                            defaultValue={customer?.company_name ?? ''}
                                            required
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
                                >
                                    <Input name="name" defaultValue={customer?.name} required autoFocus={!customer} />
                                </Field>

                                <Field label={t('customers.phone')} error={errors.phone}>
                                    <Input
                                        name="phone"
                                        type="tel"
                                        dir="ltr"
                                        inputMode="tel"
                                        autoComplete="tel"
                                        defaultValue={customer?.phone}
                                        required
                                    />
                                </Field>

                                <button
                                    type="button"
                                    onClick={toggleOptional}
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
                                </div>

                                <div className="flex items-center gap-3">
                                    <Button icon={Check} disabled={processing}>
                                        {t('app.save')}
                                    </Button>
                                    <LinkButton variant="ghost" href="/customers">
                                        {t('app.cancel')}
                                    </LinkButton>
                                </div>
                            </div>
                        </Card>
                    );
                }}
            </Form>
        </AppLayout>
    );
}
