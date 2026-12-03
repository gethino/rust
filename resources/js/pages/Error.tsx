import { Head, Link } from '@inertiajs/react';

import { useDocumentDirection } from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function Error({ error }: { error: { status: number; message: string } }) {
    const { t, tMessage } = useLocale();

    useDocumentDirection();

    const message = error.status >= 500 ? t('error.server') : tMessage(error.message);

    return (
        <>
            <Head title={String(error.status)} />
            <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
                <p className="text-4xl font-semibold tabular-nums text-muted">{error.status}</p>
                <p className="max-w-sm">{message}</p>
                <Link href="/" className="min-h-11 px-4 py-2.5 text-sm text-brand underline">
                    {t('app.dashboard')}
                </Link>
            </main>
        </>
    );
}
