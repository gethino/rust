import { Form, router, usePage } from '@inertiajs/react';
import { Ban, Building2, Copy, LogIn, Plus, Power } from 'lucide-react';
import { useState } from 'react';

import { Badge, Button, Card, Field, Input, Ltr, NameInput, Select } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Locale } from '@/types';

interface Company {
    id: number;
    name: string;
    slug: string;
    locale: Locale;
    disabledAt: string | null;
    createdAt: string;
}

export default function Companies({ companies }: { companies: Company[] }) {
    const { locale, t } = useLocale();
    const { flash } = usePage();
    const date = (value: string) => new Date(value).toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB');

    return (
        <AppLayout title={t('companies.title')} subtitle={t('companies.subtitle')}>
            {typeof flash.invitation_url === 'string' && <InvitationLink url={flash.invitation_url} />}

            <Card title={t('companies.new')} icon={Plus}>
                <Form
                    action="/admin/companies"
                    method="post"
                    resetOnSuccess
                    options={{ preserveScroll: true }}
                    className="grid gap-4 sm:grid-cols-2"
                >
                    {({ errors, processing }) => (
                        <>
                            <Field label={t('company.name')} error={errors.name}>
                                <NameInput name="name" placeholder={t('company.name_hint')} required />
                            </Field>
                            <Field label={t('companies.slug')} error={errors.slug}>
                                <Input name="slug" dir="ltr" required />
                            </Field>
                            <Field label={t('companies.owner_email')} error={errors.owner_email}>
                                <Input type="email" name="owner_email" dir="ltr" required />
                            </Field>
                            <Field label={t('company.locale')} error={errors.locale}>
                                <Select name="locale" defaultValue="ar">
                                    <option value="ar">العربية</option>
                                    <option value="en">English</option>
                                </Select>
                            </Field>
                            <div className="sm:col-span-2">
                                <Button icon={Plus} disabled={processing}>
                                    {t('companies.create')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </Card>

            <Card title={t('companies.title')} icon={Building2}>
                <ul className="divide-y divide-line">
                    {companies.map((company) => (
                        <li
                            key={company.id}
                            className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center"
                        >
                            <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-2 font-medium">
                                    <span className="truncate">{company.name}</span>
                                    <Badge tone={company.disabledAt ? 'danger' : 'success'}>
                                        {company.disabledAt
                                            ? t('companies.status_disabled')
                                            : t('companies.status_active')}
                                    </Badge>
                                </p>
                                <p className="text-sm text-muted">
                                    <Ltr>{company.slug}</Ltr> · {company.locale === 'ar' ? 'العربية' : 'English'} ·{' '}
                                    {t('companies.created_at')}: {date(company.createdAt)}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {!company.disabledAt && (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        icon={LogIn}
                                        onClick={() => router.post(`/admin/companies/${company.id}/impersonation`)}
                                    >
                                        {t('companies.impersonate')}
                                    </Button>
                                )}
                                {company.disabledAt ? (
                                    <Button
                                        type="button"
                                        variant="secondary"
                                        icon={Power}
                                        onClick={() =>
                                            router.delete(`/admin/companies/${company.id}/disabled`, {
                                                preserveScroll: true,
                                            })
                                        }
                                    >
                                        {t('companies.enable')}
                                    </Button>
                                ) : (
                                    <Button
                                        type="button"
                                        variant="danger"
                                        icon={Ban}
                                        onClick={() =>
                                            confirm(t('companies.disable_confirm', { name: company.name })) &&
                                            router.post(
                                                `/admin/companies/${company.id}/disabled`,
                                                {},
                                                { preserveScroll: true },
                                            )
                                        }
                                    >
                                        {t('companies.disable')}
                                    </Button>
                                )}
                            </div>
                        </li>
                    ))}
                </ul>
            </Card>
        </AppLayout>
    );
}

function InvitationLink({ url }: { url: string }) {
    const { t } = useLocale();
    const [copied, setCopied] = useState(false);

    return (
        <Card title={t('companies.invitation')}>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <p className="min-w-0 text-sm break-all">
                    <Ltr>{url}</Ltr>
                </p>
                <Button
                    type="button"
                    variant="secondary"
                    icon={Copy}
                    onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}
                >
                    {copied ? t('members.copied') : t('members.copy_link')}
                </Button>
            </div>
        </Card>
    );
}
