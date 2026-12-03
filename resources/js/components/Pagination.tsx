import { Link } from '@inertiajs/react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

import { useLocale } from '@/lib/i18n';
import type { Paginator } from '@/types';

const link =
    'inline-flex min-h-11 items-center gap-1 rounded-[10px] border border-line bg-surface px-3 text-sm font-medium hover:border-brand hover:text-brand-text dark:bg-white/5';

/** Prev/next footer for a list card. */
export function Pagination({ page }: { page: Paginator<unknown> }) {
    const { t } = useLocale();

    if (page.last_page <= 1) {
        return null;
    }

    return (
        <nav className="flex items-center justify-between gap-3 border-t border-line px-4 py-3">
            <span className="text-sm text-muted">
                {t('app.page', { current: page.current_page, last: page.last_page })}
            </span>
            <div className="flex gap-2">
                {page.prev_page_url && (
                    <Link href={page.prev_page_url} preserveScroll className={link}>
                        <ChevronRight aria-hidden className="size-4 ltr:rotate-180" />
                        {t('app.previous')}
                    </Link>
                )}
                {page.next_page_url && (
                    <Link href={page.next_page_url} preserveScroll className={link}>
                        {t('app.next')}
                        <ChevronLeft aria-hidden className="size-4 ltr:rotate-180" />
                    </Link>
                )}
            </div>
        </nav>
    );
}
