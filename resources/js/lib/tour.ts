import { router } from '@inertiajs/react';
import {
    BadgeCheck,
    Banknote,
    Building2,
    ChartPie,
    FolderKanban,
    Globe,
    History,
    Landmark,
    LayoutDashboard,
    type LucideIcon,
    Package,
    Puzzle,
    ReceiptText,
    Ruler,
    ShieldCheck,
    ShoppingCart,
    SquareKanban,
    UserCog,
    UserRound,
    Users,
    Wallet,
} from 'lucide-react';

import type { TranslationKey, useLocale } from '@/lib/i18n';
import type { Permission } from '@/types';

type Translate = ReturnType<typeof useLocale>['t'];

interface TourStep {
    /** Names the step: its texts are `tour.<tour>.<at>` and `tour.<tour>.<at>_body`, its target `data-tour="<tour>.<at>"`. */
    at: string;
    /** The `data-tour` value to highlight when it isn't `<tour>.<at>`. */
    target?: string;
    /** The page the target is on; left out to stay on the page of the step before. */
    page?: string;
    /** The `data-tour` value to click when the target isn't showing yet, such as the button that opens its dialog. */
    open?: string;
    permission?: Permission | Permission[];
    /** Title and body in plain English, for the platform pages, which aren't translated. */
    text?: [title: string, body: string];
}

export interface Tour {
    id: string;
    icon: LucideIcon;
    /** The section the tour is about, named in its first step. */
    section: TranslationKey;
    /** The page the tour belongs to. */
    path: string;
    /** The menu link its first step highlights, when it isn't the one to `path`. */
    nav?: string;
    /** Any one of these is enough. A module's permissions count only while the module is on. */
    permission?: Permission | Permission[];
    superAdmin?: boolean;
    /** The name in plain English, for the platform pages. */
    label?: string;
    steps: TourStep[];
}

/**
 * To add a tour: list it here, mark its targets with `data-tour` (`tour` on Card and Field), and write its texts in both
 * languages. A target that isn't on the page, such as an empty list's first row, is explained without a highlight.
 */
export const tours: Tour[] = [
    {
        id: 'dashboard',
        icon: LayoutDashboard,
        section: 'app.dashboard',
        path: '/dashboard',
        steps: [
            {
                at: 'shortcuts',
                page: '/dashboard',
                permission: ['invoices.create_edit', 'customers.manage', 'products.manage'],
            },
            {
                at: 'stats',
                page: '/dashboard',
                permission: [
                    'customers.view',
                    'products.view',
                    'expenses.view',
                    'reports.view_sales',
                    'reports.view_profit_loss',
                ],
            },
            { at: 'sales', page: '/dashboard', permission: 'reports.view_sales' },
            { at: 'recent', page: '/dashboard', permission: 'invoices.view' },
            { at: 'help', page: '/dashboard' },
        ],
    },
    {
        id: 'account',
        icon: UserRound,
        section: 'account.profile',
        path: '/account',
        nav: '/account/profile',
        steps: [
            { at: 'profile', page: '/account/profile' },
            { at: 'password', page: '/account/password' },
        ],
    },
    {
        id: 'sale',
        icon: ShoppingCart,
        section: 'app.pos',
        path: '/pos',
        permission: 'pos.sell',
        steps: [{ at: 'open', page: '/pos' }, { at: 'products' }, { at: 'cart' }, { at: 'details' }, { at: 'charge' }],
    },
    {
        id: 'register',
        icon: Landmark,
        section: 'app.pos',
        path: '/registers',
        nav: '/pos',
        permission: 'pos.sell',
        steps: [
            { at: 'close', page: '/pos' },
            { at: 'expected', open: 'register.close' },
            { at: 'count' },
            { at: 'submit' },
            { at: 'history', page: '/registers' },
        ],
    },
    {
        id: 'invoice',
        icon: ReceiptText,
        section: 'app.invoices',
        path: '/invoices',
        permission: 'invoices.create_edit',
        steps: [
            { at: 'new', page: '/invoices' },
            { at: 'customer', page: '/invoices/create' },
            { at: 'items', page: '/invoices/create' },
            { at: 'totals', page: '/invoices/create' },
            { at: 'save', page: '/invoices/create' },
        ],
    },
    {
        id: 'finalize',
        icon: BadgeCheck,
        section: 'app.invoices',
        path: '/invoices',
        permission: 'invoices.finalize',
        steps: [
            { at: 'pick', target: 'invoice-link', page: '/invoices?status=proforma' },
            { at: 'button', open: 'invoice-link' },
            { at: 'pdf' },
            { at: 'more' },
        ],
    },
    {
        id: 'payment',
        icon: Banknote,
        section: 'app.invoices',
        path: '/invoices',
        permission: 'payments.record',
        steps: [
            { at: 'pick', target: 'invoice-link', page: '/invoices?status=final' },
            { at: 'amount', open: 'invoice-link' },
            { at: 'date' },
            { at: 'method' },
            { at: 'save' },
            { at: 'history', permission: 'payments.view' },
        ],
    },
    {
        id: 'board',
        icon: SquareKanban,
        section: 'app.invoices',
        path: '/invoices/board',
        nav: '/invoices',
        permission: 'invoices.board',
        steps: [
            { at: 'switch', page: '/invoices' },
            { at: 'columns', page: '/invoices/board' },
            { at: 'card', page: '/invoices/board' },
        ],
    },
    {
        id: 'customer',
        icon: Users,
        section: 'app.customers',
        path: '/customers',
        permission: 'customers.manage',
        steps: [
            { at: 'add', page: '/customers' },
            { at: 'kind', open: 'customer.add' },
            { at: 'name' },
            { at: 'phone' },
            { at: 'optional' },
            { at: 'save' },
        ],
    },
    {
        id: 'product',
        icon: Package,
        section: 'app.products',
        path: '/products',
        permission: 'products.manage',
        steps: [
            { at: 'add', page: '/products' },
            { at: 'name', open: 'product.add' },
            { at: 'category' },
            { at: 'price' },
            { at: 'active' },
            { at: 'save' },
        ],
    },
    {
        id: 'project',
        icon: FolderKanban,
        section: 'app.projects',
        path: '/projects',
        permission: 'projects.manage',
        steps: [
            { at: 'add', page: '/projects' },
            { at: 'name', open: 'project.add' },
            { at: 'customer' },
            { at: 'price' },
            { at: 'save' },
        ],
    },
    {
        id: 'expense',
        icon: Wallet,
        section: 'app.expenses',
        path: '/expenses',
        permission: 'expenses.manage',
        steps: [
            { at: 'month', page: '/expenses' },
            { at: 'add', page: '/expenses' },
            { at: 'amount', open: 'expense.add' },
            { at: 'category' },
            { at: 'receipt' },
            { at: 'save' },
        ],
    },
    {
        id: 'report',
        icon: ChartPie,
        section: 'app.reports',
        path: '/reports',
        permission: ['reports.view_sales', 'reports.view_profit_loss'],
        steps: [
            { at: 'summary', page: '/reports', permission: 'reports.view_sales' },
            { at: 'customers', page: '/reports', permission: 'reports.view_sales' },
            { at: 'unpaid', page: '/reports', permission: 'reports.view_sales' },
            { at: 'ledger', page: '/reports', permission: 'reports.view_profit_loss' },
            { at: 'profit-loss', page: '/reports', permission: 'reports.view_profit_loss' },
            { at: 'period', page: '/reports/summary', permission: 'reports.view_sales' },
            { at: 'pdf', page: '/reports/summary', permission: 'reports.view_sales' },
        ],
    },
    {
        id: 'company',
        icon: Building2,
        section: 'app.company',
        path: '/settings/company',
        nav: '/settings',
        permission: 'tenant.manage_settings',
        steps: [
            { at: 'brand', page: '/settings/company' },
            { at: 'logo' },
            { at: 'details' },
            { at: 'numbering' },
            { at: 'template' },
            { at: 'save' },
        ],
    },
    {
        id: 'module',
        icon: Puzzle,
        section: 'app.modules',
        path: '/settings/modules',
        nav: '/settings',
        permission: 'tenant.manage_modules',
        steps: [{ at: 'toggle', page: '/settings/modules' }, { at: 'methods' }, { at: 'count' }, { at: 'save' }],
    },
    {
        id: 'unit',
        icon: Ruler,
        section: 'units.tab',
        path: '/settings/units',
        nav: '/settings',
        permission: 'products.manage',
        steps: [{ at: 'list', page: '/settings/units' }, { at: 'add' }],
    },
    {
        id: 'member',
        icon: UserCog,
        section: 'app.members',
        path: '/settings/members',
        nav: '/settings',
        permission: 'tenant.manage_members_roles',
        steps: [{ at: 'list', page: '/settings/members' }, { at: 'direct' }, { at: 'invite' }],
    },
    {
        id: 'role',
        icon: ShieldCheck,
        section: 'app.roles',
        path: '/settings/roles',
        nav: '/settings',
        permission: 'tenant.manage_members_roles',
        steps: [
            { at: 'list', page: '/settings/roles' },
            { at: 'add', page: '/settings/roles' },
            { at: 'name', page: '/settings/roles/create' },
            { at: 'permissions', page: '/settings/roles/create' },
            { at: 'save', page: '/settings/roles/create' },
        ],
    },
    {
        id: 'activity',
        icon: History,
        section: 'app.activity',
        path: '/settings/activity',
        nav: '/settings',
        permission: 'tenant.manage_settings',
        steps: [{ at: 'list', page: '/settings/activity' }],
    },
    {
        id: 'platform',
        icon: Globe,
        section: 'app.companies',
        path: '/admin',
        nav: '/admin/companies',
        superAdmin: true,
        label: 'Manage companies',
        steps: [
            {
                at: 'new',
                page: '/admin/companies',
                text: [
                    'Create a company',
                    'Enter its name, short name and owner. Invite the owner by link, or create their account now.',
                ],
            },
            {
                at: 'list',
                page: '/admin/companies',
                text: ['All companies', 'Open one to change its modules, add people, or disable it.'],
            },
            {
                at: 'waitlist',
                page: '/admin/waitlist',
                text: ['Waitlist', 'People who asked to hear when the app opens, with a WhatsApp link to each.'],
            },
            {
                at: 'activity',
                page: '/admin/activity',
                text: ['Activity', 'What happened across every company. Pick one to see only its activity.'],
            },
        ],
    },
];

/** The tours for what this person may use, each with only the steps they can see. */
export function allowedTours(permissions: Permission[], inCompany: boolean, isSuperAdmin: boolean): Tour[] {
    const can = (needed?: Permission | Permission[]) =>
        !needed || [needed].flat().some((permission) => permissions.includes(permission));

    return tours
        .filter((tour) => (tour.superAdmin ? isSuperAdmin : inCompany && can(tour.permission)))
        .map((tour) => ({ ...tour, steps: tour.steps.filter((step) => can(step.permission)) }));
}

/** Starts the dashboard tour, which every member may take. */
export function startWelcomeTour(permissions: Permission[], t: Translate) {
    const tour = allowedTours(permissions, true, false).find(({ id }) => id === 'dashboard');

    return tour && startTour(tour, t);
}

export const tourLabel = (tour: Tour, t: Translate) => tour.label ?? t(`tour.${tour.id}` as TranslationKey);

/** Phones and desktops can each have their own copy of a target; use the one on screen. */
const visible = (target: string) =>
    [...document.querySelectorAll<HTMLElement>(`[data-tour="${target}"]`)].find((element) => element.checkVisibility());

/** Waits for a target that a visit or a click is about to show, for at most two seconds. */
async function appear(target: string) {
    for (let waited = 0; !visible(target) && waited < 2000; waited += 50) {
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
}

const isAt = (page: string) => {
    const { pathname, search } = window.location;

    return page === (page.includes('?') ? pathname + search : pathname);
};

export async function startTour(tour: Tour, t: Translate) {
    const { driver } = await import('driver.js');
    const section = t(tour.section);
    const steps = [
        // Already there: no need to point at the menu.
        ...(isAt(tour.steps[0].page ?? tour.path)
            ? []
            : [
                  {
                      target: `nav:${tour.nav ?? tour.path}`,
                      page: undefined,
                      open: undefined,
                      title: section,
                      body: t(tour.nav === '/settings' ? 'tour.nav_settings' : 'tour.nav', { section }),
                  },
              ]),
        ...tour.steps.map(({ at, target, page, open, text }) => ({
            target: target ?? `${tour.id}.${at}`,
            page,
            open,
            title: text?.[0] ?? t(`tour.${tour.id}.${at}` as TranslationKey),
            body: text?.[1] ?? t(`tour.${tour.id}.${at}_body` as TranslationKey),
        })),
    ];

    let latest = 0;
    const go = async (index: number) => {
        const step = steps[index];
        if (!step) {
            guide.destroy();
            return;
        }

        const turn = ++latest;
        const { target, page, open } = step;
        const dialog = document.querySelector<HTMLDialogElement>('dialog[open]');
        const shown = visible(target);
        if (dialog && !(shown && dialog.contains(shown))) {
            dialog.close();
        }
        if (page && !isAt(page)) {
            await new Promise<void>((resolve) => router.visit(page, { onFinish: () => resolve() }));
            await appear(target);
        } else if (open && !visible(target)) {
            const opener = visible(open);
            if (opener) {
                opener.click();
                await appear(target);
            }
        }
        // Closed, or sent on to another step, while waiting.
        if (guide.isActive() && turn === latest) {
            guide.moveTo(index);
        }
    };
    const stop = () => guide.destroy();

    const guide = driver({
        steps: steps.map(({ target, title, body }) => ({
            element: () => visible(target) as Element,
            popover: { title, description: body },
        })),
        disableActiveInteraction: true,
        stageRadius: 12,
        showProgress: true,
        progressText: t('tour.progress', { current: '{{current}}', total: '{{total}}' }),
        nextBtnText: t('app.next'),
        prevBtnText: t('app.previous'),
        doneBtnText: t('tour.done'),
        closeBtnLabel: t('app.close'),
        onNextClick: (_element, _step, { index = 0 }) => void go(index + 1),
        onPrevClick: (_element, _step, { index = 0 }) => void go(index - 1),
        onDestroyed: () => window.removeEventListener('popstate', stop),
    });

    // The browser's back button leaves the page a step is on.
    window.addEventListener('popstate', stop);
    guide.drive();
}
