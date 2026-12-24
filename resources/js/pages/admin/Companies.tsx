import { Form, Link, router, usePage } from '@inertiajs/react';
import { Ban, Building2, Plus, Power } from 'lucide-react';
import { useState } from 'react';

import { confirmAction } from '@/components/ConfirmDialog';
import { Badge, Button, Card, Field, Input, Ltr, NameInput, Select } from '@/components/ui';
import GeneratedPassword from '@/components/GeneratedPassword';
import InvitationLink from '@/components/InvitationLink';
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
    const [ownerMode, setOwnerMode] = useState('invite');
    const date = (value: string) => new Date(value).toLocaleDateString(locale === 'ar' ? 'ar-LY' : 'en-GB');

    return (
        <AppLayout title={t('companies.title')} subtitle={t('companies.subtitle')}>
            {typeof flash.invitation_url === 'string' && <InvitationLink url={flash.invitation_url} />}
            {typeof flash.generated_password === 'string' && (
                <GeneratedPassword username={flash.account_username} password={flash.generated_password} />
            )}

            <Card title={t('companies.new')} icon={Plus} tour="platform.new">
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
                            <Field label={t('companies.owner_mode')} error={errors.owner_mode}>
                                <Select
                                    name="owner_mode"
                                    value={ownerMode}
                                    onChange={(event) => setOwnerMode(event.target.value)}
                                >
                                    <option value="invite">{t('companies.owner_invite')}</option>
                                    <option value="account">{t('companies.owner_account')}</option>
                                </Select>
                            </Field>
                            {ownerMode === 'account' && (
                                <>
                                    <Field label={t('auth.name')} error={errors.owner_name}>
                                        <NameInput name="owner_name" autoComplete="off" required />
                                    </Field>
                                    <Field label={t('auth.username')} error={errors.owner_username}>
                                        <Input
                                            name="owner_username"
                                            dir="ltr"
                                            autoComplete="off"
                                            autoCapitalize="none"
                                            required
                                        />
                                    </Field>
                                    <Field label={t('companies.password_optional')} error={errors.owner_password}>
                                        <Input
                                            type="password"
                                            name="owner_password"
                                            dir="ltr"
                                            autoComplete="new-password"
                                        />
                                    </Field>
                                </>
                            )}
                            <div className="sm:col-span-2">
                                <Button icon={Plus} disabled={processing}>
                                    {t('companies.create')}
                                </Button>
                            </div>
                        </>
                    )}
                </Form>
            </Card>

            <Card title={t('companies.title')} icon={Building2} tour="platform.list">
                <ul className="divide-y divide-line">
                    {companies.map((company) => (
                        <li
                            key={company.id}
                            className="grid gap-3 py-3 first:pt-0 last:pb-0 sm:grid-cols-[1fr_auto] sm:items-center"
                        >
                            <div className="min-w-0">
                                <p className="flex flex-wrap items-center gap-2 font-medium">
                                    <Link
                                        href={`/admin/companies/${company.id}`}
                                        className="truncate hover:text-brand-text"
                                    >
                                        {company.name}
                                    </Link>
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
                                            confirmAction(
                                                t('companies.disable_confirm', { name: company.name }),
                                                () =>
                                                    router.post(
                                                        `/admin/companies/${company.id}/disabled`,
                                                        {},
                                                        { preserveScroll: true },
                                                    ),
                                                { danger: true },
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
