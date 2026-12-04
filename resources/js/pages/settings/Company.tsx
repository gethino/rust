import { Form, router } from '@inertiajs/react';
import { Check, ImageUp, Trash2 } from 'lucide-react';

import { Button, Card, Field, Input, Select, Textarea } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Locale, PdfTemplate } from '@/types';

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
    default_template: PdfTemplate;
    templates: PdfTemplate[];
    logo_url: string | null;
}

const maxLogoBytes = 1024 * 1024;

export default function Company({ company, default_template, templates, logo_url }: Props) {
    const { t } = useLocale();

    return (
        <AppLayout title={t('company.title')} subtitle={t('company.subtitle')}>
            <Logo url={logo_url} companyName={company.name} />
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
                            <fieldset className="grid gap-1.5">
                                <legend className="mb-1.5 text-[13px] font-medium">{t('company.template')}</legend>
                                <div className="grid gap-3 sm:grid-cols-3">
                                    {templates.map((template) => (
                                        <label
                                            key={template}
                                            className="flex min-h-11 cursor-pointer gap-3 rounded-xl border border-line p-4 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-brand"
                                        >
                                            <input
                                                type="radio"
                                                name="default_template"
                                                value={template}
                                                defaultChecked={template === default_template}
                                                className="mt-0.5 size-4 shrink-0 accent-brand"
                                            />
                                            <span className="grid gap-0.5">
                                                <span className="text-sm font-semibold">
                                                    {t(`pdf.template.${template}`)}
                                                </span>
                                                <span className="text-xs text-muted">
                                                    {t(`pdf.template.${template}.hint`)}
                                                </span>
                                            </span>
                                        </label>
                                    ))}
                                </div>
                                {errors.default_template && <FieldError message={errors.default_template} />}
                            </fieldset>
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

function FieldError({ message }: { message: string }) {
    const { tMessage } = useLocale();

    return <span className="text-sm text-danger-text">{tMessage(message)}</span>;
}

function Logo({ url, companyName }: { url: string | null; companyName: string }) {
    const { t } = useLocale();

    return (
        <Card title={t('company.logo')} icon={ImageUp}>
            <Form
                action="/settings/company/logo"
                method="post"
                options={{ preserveScroll: true }}
                resetOnSuccess
                className="flex flex-wrap items-center gap-4"
            >
                {({ errors, processing, submit, setError, clearErrors }) => (
                    <>
                        <div className="flex h-20 w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-dashed border-line bg-paper p-2">
                            {url ? (
                                <img src={url} alt={companyName} className="max-h-full max-w-full object-contain" />
                            ) : (
                                <span className="truncate px-2 text-sm font-semibold text-paper-ink">
                                    {companyName}
                                </span>
                            )}
                        </div>
                        <div className="grid min-w-0 flex-1 basis-60 gap-2">
                            <p className="text-sm text-muted">
                                {url ? t('company.logo_hint') : `${t('company.logo_none')} ${t('company.logo_hint')}`}
                            </p>
                            <div className="flex flex-wrap gap-2">
                                <label
                                    className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-brand bg-brand px-4 text-sm font-medium text-white hover:bg-brand-strong has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand ${processing ? 'pointer-events-none opacity-50' : ''}`}
                                >
                                    <ImageUp aria-hidden className="size-4 shrink-0" />
                                    {url ? t('company.logo_replace') : t('company.logo_upload')}
                                    <input
                                        type="file"
                                        name="logo"
                                        accept="image/png,image/jpeg"
                                        className="sr-only"
                                        onChange={(event) => {
                                            const file = event.target.files?.[0];
                                            if (!file) {
                                                return;
                                            }
                                            const problem = !['image/png', 'image/jpeg'].includes(file.type)
                                                ? 'image'
                                                : file.size > maxLogoBytes
                                                  ? 'too_big'
                                                  : null;
                                            if (problem) {
                                                event.target.value = '';
                                                setError('logo', problem);
                                            } else {
                                                clearErrors('logo');
                                                submit();
                                            }
                                        }}
                                    />
                                </label>
                                {url && (
                                    <Button
                                        type="button"
                                        variant="danger"
                                        icon={Trash2}
                                        disabled={processing}
                                        onClick={() =>
                                            confirm(t('company.logo_remove_confirm')) &&
                                            router.delete('/settings/company/logo', { preserveScroll: true })
                                        }
                                    >
                                        {t('company.logo_remove')}
                                    </Button>
                                )}
                            </div>
                            {errors.logo && <FieldError message={errors.logo} />}
                        </div>
                    </>
                )}
            </Form>
        </Card>
    );
}
