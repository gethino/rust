import { Head, router } from '@inertiajs/react';
import { Languages, Moon, ReceiptText, Sun } from 'lucide-react';
import type { ReactNode } from 'react';

import { IconButton } from '@/components/ui';
import { Flash, useDocumentDirection } from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

export default function GuestLayout({
    title,
    subtitle,
    children,
}: {
    title: string;
    subtitle?: string;
    children: ReactNode;
}) {
    const { locale, t } = useLocale();
    const { dark, toggle } = useTheme();

    useDocumentDirection();

    return (
        <>
            <Head title={title} />

            <div className="flex min-h-dvh flex-col items-center justify-center bg-linear-to-br from-brand-soft via-canvas to-info-soft/60 px-4 py-10">
                <div className="mb-6 flex items-center gap-3 rounded-2xl border border-line bg-surface px-4 py-3 shadow-sm">
                    <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand text-white">
                        <ReceiptText aria-hidden className="size-5" />
                    </span>
                    <span className="text-lg font-bold">{t('app.tagline')}</span>
                </div>

                <main className="w-full max-w-md overflow-hidden rounded-3xl border border-line bg-surface shadow-lg">
                    <div className="h-1 bg-linear-to-r from-info-text to-brand" />
                    <div className="p-6 sm:p-8">
                        <h1 className="text-center text-2xl font-bold">{title}</h1>
                        {subtitle && <p className="mt-2 text-center text-sm text-muted">{subtitle}</p>}
                        <div className="mt-6 grid gap-4">
                            <Flash />
                            {children}
                        </div>
                    </div>
                </main>

                <div className="mt-6 flex items-center gap-1">
                    <button
                        type="button"
                        onClick={() => router.put('/locale', { locale: locale === 'ar' ? 'en' : 'ar' })}
                        className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-4 text-sm text-muted hover:bg-surface hover:text-ink"
                    >
                        <Languages aria-hidden className="size-4" />
                        {t('app.language')}
                    </button>
                    <IconButton
                        icon={dark ? Sun : Moon}
                        label={dark ? t('app.theme_light') : t('app.theme_dark')}
                        onClick={toggle}
                        className="hover:bg-surface"
                    />
                </div>
            </div>
        </>
    );
}
