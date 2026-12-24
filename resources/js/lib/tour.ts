import { router } from '@inertiajs/react';

import type { TranslationKey, useLocale } from '@/lib/i18n';

interface TourStep {
    /** The `data-tour` value of the part to highlight. */
    target: string;
    /** The page the target is on; left out when it is on every page. */
    page?: string;
    title: TranslationKey;
    body: TranslationKey;
}

/** To add a tour: list its steps here, mark their targets with `data-tour`, and call `startTour` from a button. */
export const tours = {
    invoice: [
        { target: 'nav-invoices', title: 'tour.invoice.nav', body: 'tour.invoice.nav_body' },
        { target: 'invoice-new', page: '/invoices', title: 'tour.invoice.new', body: 'tour.invoice.new_body' },
        {
            target: 'invoice-customer',
            page: '/invoices/create',
            title: 'tour.invoice.customer',
            body: 'tour.invoice.customer_body',
        },
        {
            target: 'invoice-items',
            page: '/invoices/create',
            title: 'tour.invoice.items',
            body: 'tour.invoice.items_body',
        },
        {
            target: 'invoice-totals',
            page: '/invoices/create',
            title: 'tour.invoice.totals',
            body: 'tour.invoice.totals_body',
        },
        {
            target: 'invoice-save',
            page: '/invoices/create',
            title: 'tour.invoice.save',
            body: 'tour.invoice.save_body',
        },
    ],
} satisfies Record<string, TourStep[]>;

/** Phones and desktops can each have their own copy of a target; highlight the one on screen. */
const visible = (target: string) =>
    [...document.querySelectorAll(`[data-tour="${target}"]`)].find((element) => element.checkVisibility()) as Element;

export async function startTour(steps: TourStep[], t: ReturnType<typeof useLocale>['t']) {
    const { driver } = await import('driver.js');

    const go = (index: number) => {
        const step = steps[index];
        if (!step) {
            tour.destroy();
        } else if (!step.page || step.page === window.location.pathname) {
            tour.moveTo(index);
        } else {
            router.visit(step.page, { onSuccess: () => tour.isActive() && tour.moveTo(index) });
        }
    };
    const stop = () => tour.destroy();

    const tour = driver({
        steps: steps.map(({ target, page, title, body }) => ({
            element: () => visible(target),
            // Without a page the target is either there already or hidden, like the sidebar on phones.
            waitForElement: page ? 2000 : 0,
            popover: { title: t(title), description: t(body) },
        })),
        disableActiveInteraction: true,
        stageRadius: 12,
        showProgress: true,
        progressText: t('tour.progress', { current: '{{current}}', total: '{{total}}' }),
        nextBtnText: t('app.next'),
        prevBtnText: t('app.previous'),
        doneBtnText: t('tour.done'),
        closeBtnLabel: t('app.close'),
        onNextClick: (_element, _step, { index = 0 }) => go(index + 1),
        onPrevClick: (_element, _step, { index = 0 }) => go(index - 1),
        onDestroyed: () => window.removeEventListener('popstate', stop),
    });

    // The browser's back button leaves the page a step is on.
    window.addEventListener('popstate', stop);
    tour.drive();
}
