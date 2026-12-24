import { usePage } from '@inertiajs/react';
import { CircleHelp } from 'lucide-react';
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

    if (tours.length === 0) {
        return null;
    }

    const list = (items: Tour[], close: () => void) => (
        <ul className="-mx-2 grid grid-cols-2 gap-x-1">
            {items.map((tour) => (
                <li key={tour.id}>
                    <button
                        type="button"
                        onClick={() => {
                            close();
                            void startTour(tour, t);
                        }}
                        className="flex min-h-11 w-full items-center gap-2.5 rounded-xl px-2 py-1 text-start text-sm font-medium hover:bg-canvas dark:hover:bg-white/5"
                    >
                        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand-text">
                            <tour.icon aria-hidden className="size-4" />
                        </span>
                        {tourLabel(tour, t)}
                    </button>
                </li>
            ))}
        </ul>
    );

    return (
        <>
            <IconButton
                icon={CircleHelp}
                label={t('tour.menu')}
                aria-haspopup="dialog"
                data-tour="dashboard.help"
                onClick={() => setOpen(true)}
            />
            <FormDialog open={open} onClose={() => setOpen(false)} title={t('tour.menu')}>
                {(close) => (
                    <>
                        {here.length > 0 && (
                            <section className="border-b border-line pb-3">
                                <h3 className="text-xs font-semibold text-muted">{t('tour.this_page')}</h3>
                                {list(here, close)}
                            </section>
                        )}
                        {list(others, close)}
                    </>
                )}
            </FormDialog>
        </>
    );
}
