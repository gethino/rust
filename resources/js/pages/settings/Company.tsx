import { Form } from '@inertiajs/react';
import { Check } from 'lucide-react';

import { Button, Card, Field, Input, Select, Textarea } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Locale } from '@/types';

interface Props {
    company: {
        name: string;
        phone: string | null;
        address: string | null;
        bank_details: string | null;
        locale: Locale;
        proforma_prefix: string;
        invoice_prefix: string;
    };
}

export default function Company({ company }: Props) {
    const { t } = useLocale();

    return (
        <AppLayout title={t('company.title')} subtitle={t('company.subtitle')}>
            <Card>
                <Form action="/settings/company" method="put" options={{ preserveScroll: true }} className="grid gap-4">
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('company.name')} error={errors.name}>
                                <Input name="name" defaultValue={company.name} required />
                            </Field>
                            <Field label={t('company.phone')} error={errors.phone}>
                                <Input
                                    name="phone"
                                    type="tel"
                                    dir="ltr"
                                    inputMode="tel"
                                    defaultValue={company.phone ?? ''}
                                />
                            </Field>
                            <Field label={t('company.address')} error={errors.address}>
                                <Textarea name="address" defaultValue={company.address ?? ''} />
                            </Field>
                            <Field label={t('company.bank_details')} error={errors.bank_details}>
                                <Textarea name="bank_details" defaultValue={company.bank_details ?? ''} />
                            </Field>
                            <div className="grid gap-4 sm:grid-cols-3">
                                <Field label={t('company.locale')} error={errors.locale}>
                                    <Select name="locale" defaultValue={company.locale}>
                                        <option value="ar">العربية</option>
                                        <option value="en">English</option>
                                    </Select>
                                </Field>
                                <Field label={t('company.proforma_prefix')} error={errors.proforma_prefix}>
                                    <Input
                                        name="proforma_prefix"
                                        dir="ltr"
                                        defaultValue={company.proforma_prefix}
                                        required
                                    />
                                </Field>
                                <Field label={t('company.invoice_prefix')} error={errors.invoice_prefix}>
                                    <Input
                                        name="invoice_prefix"
                                        dir="ltr"
                                        defaultValue={company.invoice_prefix}
                                        required
                                    />
                                </Field>
                            </div>
                            <div>
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </Card>
        </AppLayout>
    );
}
