import { Form, router } from '@inertiajs/react';
import { Check, Copy, Download, Eye, FileUp, ImageUp, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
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
                            <div data-tour="company.details" className="grid gap-4">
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
                            </div>
                            <div data-tour="company.numbering" className="grid gap-4 sm:grid-cols-3">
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
                            <TemplateChoice
                                templates={templates}
                                defaultTemplate={default_template}
                                htmlTemplate={html_template}
                                htmlSample={html_sample}
                                htmlInstructions={html_ai_instructions}
                                errors={errors}
                            />
                            <div>
                                <Button icon={Check} disabled={processing} data-tour="company.save">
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

function TemplateChoice({
    templates,
    defaultTemplate,
    htmlTemplate,
    htmlSample,
    htmlInstructions,
    errors,
}: {
    templates: PdfTemplate[];
    defaultTemplate: PdfTemplate;
    htmlTemplate: string | null;
    htmlSample: string;
    htmlInstructions: string;
    errors: Record<string, string>;
}) {
    const { t } = useLocale();
    const [choice, setChoice] = useState<PdfTemplate | 'custom'>(htmlTemplate ? 'custom' : defaultTemplate);
    const [html, setHtml] = useState(htmlTemplate ?? '');
    const [previewing, setPreviewing] = useState(false);
    const file = useRef<HTMLInputElement>(null);
    const custom = choice === 'custom';
    const replace = (text: string) =>
        html.trim()
            ? confirmAction(t('company.html_template_replace_confirm'), () => setHtml(text), { danger: true })
            : setHtml(text);
    const options: { value: PdfTemplate | 'custom'; title: string; hint: string }[] = [
        ...templates.map((template) => ({
            value: template,
            title: t(`pdf.template.${template}`),
            hint: t(`pdf.template.${template}.hint`),
        })),
        { value: 'custom', title: t('pdf.html'), hint: t('company.html_template_card') },
    ];

    return (
        <fieldset data-tour="company.template" className="grid gap-3">
            <legend className="mb-1.5 text-[13px] font-medium">{t('company.template')}</legend>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {options.map((option) => (
                    <label
                        key={option.value}
                        className="flex min-h-11 cursor-pointer gap-3 rounded-xl border border-line p-4 has-checked:border-brand has-checked:bg-brand-soft has-focus-visible:outline-2 has-focus-visible:outline-brand"
                    >
                        <input
                            type="radio"
                            name="template_choice"
                            value={option.value}
                            checked={choice === option.value}
                            onChange={() => {
                                setChoice(option.value);
                                if (option.value === 'custom' && !html.trim()) {
                                    setHtml(htmlSample);
                                }
                            }}
                            className="mt-0.5 size-4 shrink-0 accent-brand"
                        />
                        <span className="grid gap-0.5">
                            <span className="text-sm font-semibold">{option.title}</span>
                            <span className="text-xs text-muted">{option.hint}</span>
                        </span>
                    </label>
                ))}
            </div>
            <input type="hidden" name="default_template" value={custom ? defaultTemplate : choice} />
            {errors.default_template && <FieldError message={errors.default_template} />}
            {custom && (
                <div className="grid gap-2">
                    <p className="text-sm text-muted">{t('company.html_template_hint')}</p>
                    <Textarea
                        name="html_template"
                        dir="ltr"
                        rows={10}
                        spellCheck={false}
                        value={html}
                        onChange={(event) => setHtml(event.target.value)}
                        className="font-mono text-xs"
                    />
                    {errors.html_template && <FieldError message={errors.html_template} />}
                    <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="secondary" icon={FileUp} onClick={() => file.current?.click()}>
                            {t('company.html_template_upload')}
                        </Button>
                        <Button type="button" variant="secondary" icon={Download} onClick={() => download(htmlSample)}>
                            {t('company.html_template_download')}
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            icon={Copy}
                            onClick={() =>
                                navigator.clipboard
                                    .writeText(htmlInstructions)
                                    .then(() => toast.success(t('company.html_template_copied')))
                                    .catch(() => toast.error(t('company.html_template_copy_failed')))
                            }
                        >
                            {t('company.html_template_copy')}
                        </Button>
                        <Button
                            type="button"
                            variant="secondary"
                            icon={Eye}
                            disabled={!html.trim()}
                            onClick={() => setPreviewing(true)}
                        >
                            {t('company.html_template_preview')}
                        </Button>
                        <input
                            ref={file}
                            type="file"
                            accept=".html,.htm,.jinja,text/html"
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
                    <HtmlPreview html={html} open={previewing} onClose={() => setPreviewing(false)} />
                </div>
            )}
        </fieldset>
    );
}

/** The layout as typed, filled with sample data on the server, in a frame that can't run scripts. */
function HtmlPreview({ html, open, onClose }: { html: string; open: boolean; onClose: () => void }) {
    const { t } = useLocale();
    const dialog = useRef<HTMLDialogElement>(null);
    const [page, setPage] = useState<{ html: string | null; error_line: number | null } | null>(null);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        if (!open) {
            dialog.current?.close();
            return;
        }
        dialog.current?.showModal();
        setPage(null);
        setFailed(false);
        const controller = new AbortController();
        fetch('/settings/company/html-preview', {
            method: 'POST',
            signal: controller.signal,
            headers: { Accept: 'application/json', 'X-XSRF-TOKEN': xsrfToken() },
            body: new URLSearchParams({ html_template: html }),
        })
            .then((response) => (response.ok ? response.json() : Promise.reject(new Error('preview'))))
            .then(setPage)
            .catch((error: Error) => error.name !== 'AbortError' && setFailed(true));

        return () => controller.abort();
        // The preview shows the text as it was when the dialog opened.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open]);

    return (
        <dialog
            ref={dialog}
            onClose={onClose}
            className="m-auto h-[min(60rem,calc(100%-2rem))] w-[min(60rem,calc(100%-2rem))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/50"
        >
            {open && (
                <div className="grid h-full grid-rows-[auto_minmax(0,1fr)]">
                    <div className="flex items-center justify-between gap-3 border-b border-line p-3">
                        <p className="text-sm text-muted">{t('company.html_template_preview_hint')}</p>
                        <Button type="button" variant="secondary" icon={X} onClick={onClose}>
                            {t('app.close')}
                        </Button>
                    </div>
                    {page?.html != null ? (
                        <PreviewSheet html={page.html} title={t('company.html_template_preview')} />
                    ) : (
                        <div className="p-4 text-sm">
                            {failed && (
                                <span className="text-danger-text">{t('company.html_template_preview_failed')}</span>
                            )}
                            {page?.error_line != null && <FieldError message={`template:${page.error_line}`} />}
                        </div>
                    )}
                </div>
            )}
        </dialog>
    );
}

const A4_WIDTH = 794; // 210 mm at 96 dpi

/** The page at its printed A4 width, shrunk to fit narrow screens instead of reflowing like a web page. */
function PreviewSheet({ html, title }: { html: string; title: string }) {
    const area = useRef<HTMLDivElement>(null);
    const [scale, setScale] = useState(1);
    const [height, setHeight] = useState(1123);

    useEffect(() => {
        const element = area.current;
        if (!element) {
            return;
        }
        const fit = () => setScale(Math.min(1, (element.clientWidth - 24) / A4_WIDTH));
        fit();
        const observer = new ResizeObserver(fit);
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return (
        <div ref={area} className="h-full overflow-auto bg-canvas p-3">
            <div dir="ltr" className="mx-auto" style={{ width: A4_WIDTH * scale, height: height * scale }}>
                {/* Same-origin only so the height can be read; scripts stay blocked. */}
                <iframe
                    title={title}
                    sandbox="allow-same-origin"
                    srcDoc={html}
                    onLoad={(event) =>
                        setHeight(event.currentTarget.contentDocument?.documentElement.scrollHeight ?? 1123)
                    }
                    className="block border-0 bg-white"
                    style={{ width: A4_WIDTH, height, transform: `scale(${scale})`, transformOrigin: 'top left' }}
                />
            </div>
        </div>
    );
}

function xsrfToken() {
    return decodeURIComponent(document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/)?.[1] ?? '');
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
        <Card
            title={t(kind === 'brand' ? 'company.brand_logo' : 'company.logo')}
            icon={ImageUp}
            tour={kind === 'brand' ? 'company.brand' : 'company.logo'}
        >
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
