import { Head, Link, router } from '@inertiajs/react';
import { Languages, Moon, Sun } from 'lucide-react';
import type { ReactNode } from 'react';

import BrandMark from '@/components/BrandMark';
import { IconButton } from '@/components/ui';
import Toasts from '@/components/Toasts';
import { useDocumentDirection } from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';
import { brand } from '@/pages/landing/copy';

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
            <Toasts />

            <div className="flex min-h-dvh flex-col items-center justify-center bg-canvas px-4 py-10">
                <Link href="/" className="mb-8 flex items-center gap-2.5 text-lg font-extrabold">
                    <BrandMark />
                    {brand[locale]}
                </Link>

                <main className="w-full max-w-md rounded-2xl border border-line bg-surface shadow-sm">
                    <div className="p-6 sm:p-8">
                        <h1 className="text-center text-2xl font-bold">{title}</h1>
                        {subtitle && <p className="mt-2 text-center text-sm text-muted">{subtitle}</p>}
                        <div className="mt-6 grid gap-4">{children}</div>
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
