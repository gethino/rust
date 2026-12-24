import { usePage } from '@inertiajs/react';
import { ChevronLeft, CircleHelp } from 'lucide-react';
import { useState } from 'react';

import { FormDialog } from '@/components/FormDialog';
import { IconButton } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { allowedTours, startTour, type Tour, tourLabel } from '@/lib/tour';

/** The help button: lists the guided tours this person can take, the current page's first. */
export function TourMenu() {
    const { props, url } = usePage();
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const path = url.split('?')[0];
    const tours = allowedTours(props.permissions, props.tenant !== null, props.auth?.isSuperAdmin ?? false);
    const here = tours.filter((tour) => path.startsWith(tour.path));
    const others = tours.filter((tour) => !here.includes(tour));
    const groups = [...new Set(others.map((tour) => tour.group))];

    if (tours.length === 0) {
        return null;
    }

    const list = (label: string, items: Tour[], close: () => void) => (
        <section key={label}>
            <h3 className="px-3 text-xs font-semibold text-muted">{label}</h3>
            <ul>
                {items.map((tour) => (
                    <li key={tour.id}>
                        <button
                            type="button"
                            onClick={() => {
                                close();
                                void startTour(tour, t);
                            }}
                            className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl px-3 text-start text-sm font-medium hover:bg-canvas dark:hover:bg-white/5"
                        >
                            {tourLabel(tour, t)}
                            <ChevronLeft aria-hidden className="size-4 shrink-0 text-muted ltr:rotate-180" />
                        </button>
                    </li>
                ))}
            </ul>
        </section>
    );

    return (
        <>
            <IconButton icon={CircleHelp} label={t('tour.menu')} aria-haspopup="dialog" onClick={() => setOpen(true)} />
            <FormDialog open={open} onClose={() => setOpen(false)} title={t('tour.menu')}>
                {(close) => (
                    <>
                        {here.length > 0 && list(t('tour.this_page'), here, close)}
                        {groups.map((group) =>
                            list(
                                t(group),
                                others.filter((tour) => tour.group === group),
                                close,
                            ),
                        )}
                    </>
                )}
            </FormDialog>
        </>
    );
}
