import { Head } from '@inertiajs/react';
import { House, TriangleAlert } from 'lucide-react';

import { LinkButton } from '@/components/ui';
import { useDocumentDirection } from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';

export default function Error({ error }: { error: { status: number; message: string } }) {
    const { t, tMessage } = useLocale();

    useDocumentDirection();

    const message = error.status >= 500 ? t('error.server') : tMessage(error.message);

    return (
        <>
            <Head title={String(error.status)} />
            <main className="flex min-h-dvh items-center justify-center px-4">
                <div className="grid w-full max-w-md justify-items-center gap-4 rounded-3xl border border-line bg-surface p-8 text-center">
                    <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-warning-soft text-warning-text">
                        <TriangleAlert aria-hidden className="size-7" />
                    </span>
                    <p className="text-5xl font-bold tabular-nums">{error.status}</p>
                    <p className="text-muted">{message}</p>
                    <LinkButton href="/" icon={House}>
                        {t('app.dashboard')}
                    </LinkButton>
                </div>
            </main>
        </>
    );
}
