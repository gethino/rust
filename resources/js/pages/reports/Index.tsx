import { Link, usePage } from '@inertiajs/react';
import { BookOpen, ChartColumn, ChevronLeft, type LucideIcon, Scale, Users, Hourglass } from 'lucide-react';

import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Permission, ReportKind } from '@/types';

const reports: { kind: ReportKind; icon: LucideIcon; permission: Permission }[] = [
    { kind: 'summary', icon: ChartColumn, permission: 'reports.view_sales' },
    { kind: 'customers', icon: Users, permission: 'reports.view_sales' },
    { kind: 'unpaid', icon: Hourglass, permission: 'reports.view_sales' },
    { kind: 'ledger', icon: BookOpen, permission: 'reports.view_profit_loss' },
    { kind: 'profit-loss', icon: Scale, permission: 'reports.view_profit_loss' },
];

export default function ReportsIndex() {
    const { permissions } = usePage().props;
    const { t } = useLocale();

    return (
        <AppLayout title={t('reports.title')} subtitle={t('reports.subtitle')}>
            <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4">
                {reports
                    .filter((report) => permissions.includes(report.permission))
                    .map(({ kind, icon: Icon }) => (
                        <li key={kind}>
                            <Link
                                href={`/reports/${kind}`}
                                data-tour={`report.${kind}`}
                                className="flex h-full items-center gap-4 rounded-2xl border border-line bg-surface p-4 transition-shadow hover:shadow-md sm:p-5"
                            >
                                <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-brand-soft text-brand-text">
                                    <Icon aria-hidden className="size-6" />
                                </span>
                                <span className="grid min-w-0 flex-1 gap-1">
                                    <span className="font-semibold">{t(`reports.${kind}`)}</span>
                                    <span className="text-sm text-muted">{t(`reports.${kind}.hint`)}</span>
                                </span>
                                <ChevronLeft aria-hidden className="size-5 shrink-0 text-muted ltr:rotate-180" />
                            </Link>
                        </li>
                    ))}
            </ul>
        </AppLayout>
    );
}
