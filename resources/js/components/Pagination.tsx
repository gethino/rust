import { Link } from '@inertiajs/react';

import { useLocale } from '@/lib/i18n';
import type { Paginator } from '@/types';

const link = 'inline-flex min-h-11 items-center rounded-lg border border-line bg-white px-4 text-sm font-medium';

export function Pagination({ page }: { page: Paginator<unknown> }) {
    const { t } = useLocale();

    if (page.last_page <= 1) {
        return null;
    }

    return (
        <nav className="flex items-center justify-between gap-3">
            {page.prev_page_url ? (
                <Link href={page.prev_page_url} preserveScroll className={link}>
                    {t('app.previous')}
                </Link>
            ) : (
                <span />
            )}
            <span className="text-sm text-muted">
                {t('app.page', { current: page.current_page, last: page.last_page })}
            </span>
            {page.next_page_url ? (
                <Link href={page.next_page_url} preserveScroll className={link}>
                    {t('app.next')}
                </Link>
            ) : (
                <span />
            )}
        </nav>
    );
}
