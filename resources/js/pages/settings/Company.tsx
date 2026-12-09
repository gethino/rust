import { Form, router } from '@inertiajs/react';
import { Check, Copy, Download, FileUp, ImageUp, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { toast } from 'sonner';

import { confirmAction } from '@/components/ConfirmDialog';
import { Button, Card, Field, Input, NameInput, PhoneInput, Select, Textarea } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { useLocale } from '@/lib/i18n';
import type { Locale, PdfTemplate } from '@/types';

interface Props {
    company: {
        name: string;
        phone: string | null;
        address: string | null;
        bank_details: string | null;
        locale: Locale;
        brand_color: string;
        proforma_prefix: string;
        invoice_prefix: string;
    };
    default_template: PdfTemplate;
    templates: PdfTemplate[];
    html_template: string | null;
    html_sample: string;
    html_ai_instructions: string;
    logo_url: string | null;
    brand_logo_url: string | null;
}

const maxLogoBytes = 1024 * 1024;

export default function Company({
    company,
    default_template,
    templates,
    html_template,
    html_sample,
    html_ai_instructions,
    logo_url,
    brand_logo_url,
}: Props) {
    const { t } = useLocale();

    return (
        <SettingsLayout title={t('company.title')} subtitle={t('company.subtitle')}>
            <Logo kind="brand" url={brand_logo_url} companyName={company.name} />
            <Logo kind="invoice" url={logo_url} companyName={company.name} />
            <Card>
                <Form action="/settings/company" method="put" options={{ preserveScroll: true }} className="grid gap-4">
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('company.name')} error={errors.name}>
                                <NameInput
                                    name="name"
                                    defaultValue={company.name}
                                    placeholder={t('company.name_hint')}
                                    required
                                />
                            </Field>
                            <Field label={t('company.phone')} error={errors.phone}>
                                <PhoneInput
                                    name="phone"
                                    defaultValue={company.phone ?? ''}
                                    placeholder={t('customers.phone_hint')}
                                />
                            </Field>
                            <BrandColorField initial={company.brand_color} error={errors.brand_color} />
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
                            <HtmlTemplate
                                initial={html_template}
                                sample={html_sample}
                                instructions={html_ai_instructions}
                                error={errors.html_template}
                            />
                            <div>
                                <Button icon={Check} disabled={processing}>
                                    {t('app.save')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </Card>
        </SettingsLayout>
    );
}

function HtmlTemplate({
    initial,
    sample,
    instructions,
    error,
}: {
    initial: string | null;
    sample: string;
    instructions: string;
    error?: string;
}) {
    const { t } = useLocale();
    const [value, setValue] = useState(initial ?? '');
    const file = useRef<HTMLInputElement>(null);
    const replace = (text: string) =>
        value.trim()
            ? confirmAction(t('company.html_template_replace_confirm'), () => setValue(text), { danger: true })
            : setValue(text);

    return (
        <Field label={t('company.html_template')} error={error}>
            <div className="grid gap-2">
                <p className="text-sm text-muted">{t('company.html_template_hint')}</p>
                <Textarea
                    name="html_template"
                    dir="ltr"
                    rows={10}
                    spellCheck={false}
                    value={value}
                    onChange={(event) => setValue(event.target.value)}
                    className="font-mono text-xs"
                />
                <div className="flex flex-wrap gap-2">
                    <Button type="button" variant="secondary" icon={FileUp} onClick={() => file.current?.click()}>
                        {t('company.html_template_upload')}
                    </Button>
                    <Button type="button" variant="secondary" onClick={() => replace(sample)}>
                        {t('company.html_template_sample')}
                    </Button>
                    <Button type="button" variant="secondary" icon={Download} onClick={() => download(sample)}>
                        {t('company.html_template_download')}
                    </Button>
                    <Button
                        type="button"
                        variant="secondary"
                        icon={Copy}
                        onClick={() =>
                            navigator.clipboard
                                .writeText(instructions)
                                .then(() => toast.success(t('company.html_template_copied')))
                                .catch(() => toast.error(t('company.html_template_copy_failed')))
                        }
                    >
                        {t('company.html_template_copy')}
                    </Button>
                    <input
                        ref={file}
                        type="file"
                        accept=".html,.htm,text/html"
                        className="sr-only"
                        tabIndex={-1}
                        onChange={async (event) => {
                            const picked = event.target.files?.[0];
                            event.target.value = '';
                            if (picked) {
                                replace(await picked.text());
                            }
                        }}
                    />
                </div>
                <p className="text-sm text-muted">{t('company.html_template_copy_hint')}</p>
            </div>
        </Field>
    );
}

function download(text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/html;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'invoice-sample.html' });
    link.click();
    URL.revokeObjectURL(url);
}

function FieldError({ message }: { message: string }) {
    const { tMessage } = useLocale();

    return <span className="text-sm text-danger-text">{tMessage(message)}</span>;
}

function Logo({ kind, url, companyName }: { kind: 'brand' | 'invoice'; url: string | null; companyName: string }) {
    const { t } = useLocale();
    const endpoint = kind === 'brand' ? '/settings/company/brand-logo' : '/settings/company/logo';

    return (
        <Card title={t(kind === 'brand' ? 'company.brand_logo' : 'company.logo')} icon={ImageUp}>
            <Form
                action={endpoint}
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
                                {kind === 'brand'
                                    ? t('company.brand_logo_hint')
                                    : url
                                      ? t('company.logo_hint')
                                      : `${t('company.logo_none')} ${t('company.logo_hint')}`}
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
                                            confirmAction(
                                                t('company.logo_remove_confirm'),
                                                () => router.delete(endpoint, { preserveScroll: true }),
                                                { confirmLabel: t('company.logo_remove'), danger: true },
                                            )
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

const presets = [
    ['green', '#22b573'],
    ['blue', '#2f80ed'],
    ['purple', '#7c5cfc'],
    ['teal', '#14b8a6'],
    ['orange', '#f97316'],
    ['red', '#ef4444'],
    ['pink', '#ec4899'],
    ['slate', '#475569'],
] as const;

const hex = /^#?[0-9a-f]{6}$/i;

/** The accent color: a few ready colors, or any hex code typed in. */
function BrandColorField({ initial, error }: { initial: string; error?: string }) {
    const { t, tMessage } = useLocale();
    const [color, setColor] = useState(initial);
    const valid = hex.test(color);
    const value = valid ? `#${color.replace('#', '').toLowerCase()}` : '';

    return (
        <fieldset className="grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium">{t('company.brand_color')}</legend>
            <div className="flex flex-wrap items-center gap-2">
                {presets.map(([name, preset]) => (
                    <button
                        key={name}
                        type="button"
                        title={t(`brand.${name}`)}
                        aria-label={t(`brand.${name}`)}
                        aria-pressed={value === preset}
                        onClick={() => setColor(preset)}
                        style={{ backgroundColor: preset }}
                        className="flex size-8 items-center justify-center rounded-full text-white ring-offset-2 ring-offset-surface focus-visible:ring-2 focus-visible:ring-ink aria-pressed:ring-2 aria-pressed:ring-ink [&>svg]:opacity-0 aria-pressed:[&>svg]:opacity-100"
                    >
                        <Check aria-hidden className="size-4" />
                    </button>
                ))}
                <span
                    aria-hidden
                    style={{ backgroundColor: value || 'transparent' }}
                    className="ms-2 size-8 shrink-0 rounded-full border border-line"
                />
                <Input
                    name="brand_color"
                    dir="ltr"
                    value={color}
                    onChange={(event) => setColor(event.target.value.trim())}
                    onBlur={() => valid && setColor(value)}
                    maxLength={7}
                    placeholder="#22b573"
                    aria-label={t('company.brand_hex')}
                    aria-invalid={!valid || undefined}
                    className="max-w-32 font-mono uppercase"
                />
            </div>
            <p className="text-xs text-muted">{t('company.brand_color_hint')}</p>
            {(error || !valid) && <span className="text-sm text-danger-text">{tMessage(error ?? 'invalid')}</span>}
        </fieldset>
    );
}
