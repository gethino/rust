import { Head, router } from '@inertiajs/react';
import type { ReactNode } from 'react';

import { useDocumentDirection } from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function GuestLayout({ title, children }: { title: string; children: ReactNode }) {
    const { locale, t } = useLocale();

    useDocumentDirection();

    return (
        <>
            <Head title={title} />

            <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-10">
                <main className="w-full max-w-sm">
                    <h1 className="mb-6 text-center text-2xl font-semibold">{title}</h1>
                    <div className="rounded-xl border border-line bg-white p-5">{children}</div>
                </main>

                <button
                    type="button"
                    onClick={() => router.put('/locale', { locale: locale === 'ar' ? 'en' : 'ar' })}
                    className="mt-6 min-h-11 px-4 text-sm text-muted underline"
                >
                    {t('app.language')}
                </button>
            </div>
        </>
    );
}
