import { router } from '@inertiajs/react';
import { ChevronDown, History } from 'lucide-react';
import { useEffect, useState } from 'react';

import { type ActivityRow, ActivityRows } from '@/components/ActivityList';
import { useLocale } from '@/lib/i18n';

/**
 * A record's history, hidden until asked for. The rows are only fetched the first time it opens: a page passes the
 * `activity` prop it reloads on demand, while a dialog passes the `url` that serves them as JSON.
 */
export default function ActivityToggle({ rows: pageRows, url }: { rows?: ActivityRow[]; url?: string }) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const [fetched, setFetched] = useState<ActivityRow[]>();
    const rows = url === undefined ? pageRows : fetched;

    useEffect(() => {
        if (!open || rows !== undefined) {
            return;
        }

        if (url === undefined) {
            router.reload({ only: ['activity'] });

            return;
        }

        const controller = new AbortController();
        fetch(url, { headers: { Accept: 'application/json' }, signal: controller.signal })
            .then((response) => (response.ok ? response.json() : []))
            .then(setFetched)
            .catch(() => undefined);

        return () => controller.abort();
    }, [open, rows, url]);

    return (
        <section className="rounded-2xl border border-line bg-surface">
            <button
                type="button"
                onClick={() => setOpen(!open)}
                aria-expanded={open}
                className="flex min-h-11 w-full items-center gap-2 px-4 text-sm font-medium text-muted hover:text-ink"
            >
                <History aria-hidden className="size-4" />
                {t('app.activity')}
                <ChevronDown
                    aria-hidden
                    className={`ms-auto size-4 transition-transform ${open ? 'rotate-180' : ''}`}
                />
            </button>
            {open && (
                <div className="border-t border-line px-4 py-3">
                    {rows === undefined ? (
                        <p className="text-sm text-muted">{t('activity.loading')}</p>
                    ) : rows.length === 0 ? (
                        <p className="text-sm text-muted">{t('activity.empty')}</p>
                    ) : (
                        <ActivityRows rows={rows} showSubject={false} />
                    )}
                </div>
            )}
        </section>
    );
}
