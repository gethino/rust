import { Link } from '@inertiajs/react';
import { FolderKanban, Plus } from 'lucide-react';
import { useState } from 'react';

import { ItemCard, ItemFigures, LayoutSwitch, ListView, Row, td, th, useListLayout } from '@/components/ListView';
import { ListToolbar } from '@/components/ListToolbar';
import { Pagination } from '@/components/Pagination';
import { type ProjectCustomer, ProjectDialog } from '@/components/ProjectDialog';
import { Badge, Button, Card, EmptyState, Ltr, Money } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';
import { useLocale } from '@/lib/i18n';
import type { Paginator, ProjectStatus } from '@/types';

interface ProjectRow {
    id: number;
    name: string;
    status: ProjectStatus;
    customer_name: string | null;
    starts_on: string | null;
    ends_on: string | null;
    agreed_price: number | null;
    /** Null when the member may not view invoices. */
    invoiced: number | null;
}

interface Props {
    projects: Paginator<ProjectRow>;
    filters: { q: string; status: 'all' | ProjectStatus };
    customers: ProjectCustomer[];
    can_manage: boolean;
}

const statuses = ['active', 'completed', 'all'] as const;

export default function ProjectsIndex({ projects, filters, customers, can_manage }: Props) {
    const { t } = useLocale();
    const [layout, setLayout] = useListLayout();
    const [adding, setAdding] = useState(false);
    const search: Record<string, string> = filters.q ? { q: filters.q } : {};
    const newButton = can_manage && (
        <Button icon={Plus} onClick={() => setAdding(true)} data-tour="project.add">
            {t('projects.new')}
        </Button>
    );

    return (
        <AppLayout title={t('projects.title')} subtitle={t('projects.subtitle')} actions={newButton}>
            <Card flush>
                <ListToolbar
                    action="/projects"
                    query={filters.q}
                    placeholder={t('projects.search')}
                    keep={{ status: filters.status }}
                    tabs={statuses.map((status) => ({
                        label: t(`projects.status.${status}`),
                        href: `/projects?${new URLSearchParams({ ...search, status }).toString()}`,
                        active: filters.status === status,
                    }))}
                >
                    <LayoutSwitch layout={layout} onChange={setLayout} />
                </ListToolbar>

                {projects.data.length === 0 ? (
                    <EmptyState icon={FolderKanban} action={!filters.q && filters.status === 'active' && newButton}>
                        {filters.q || filters.status !== 'active' ? t('app.no_results') : t('projects.empty')}
                    </EmptyState>
                ) : (
                    <ListView
                        layout={layout}
                        table={
                            <table className="w-full text-sm">
                                <thead>
                                    <tr>
                                        <th className={th}>{t('projects.project')}</th>
                                        <th className={th}>{t('projects.customer')}</th>
                                        <th className={`${th} w-px`}>{t('projects.dates')}</th>
                                        {filters.status === 'all' && (
                                            <th className={`${th} w-px`}>{t('projects.status')}</th>
                                        )}
                                        <th className={`${th} w-px text-end whitespace-nowrap`}>
                                            {t('projects.invoiced')}
                                        </th>
                                        <th className={`${th} w-px text-end whitespace-nowrap`}>
                                            {t('projects.agreed_price')}
                                        </th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {projects.data.map((project) => (
                                        <Row key={project.id} href={`/projects/${project.id}`}>
                                            <td className={td}>
                                                <Link
                                                    href={`/projects/${project.id}`}
                                                    className="font-semibold text-brand-text hover:underline"
                                                >
                                                    {project.name}
                                                </Link>
                                            </td>
                                            <td className={td}>{project.customer_name ?? '—'}</td>
                                            <td className={`${td} whitespace-nowrap text-muted`}>
                                                <ProjectDates project={project} />
                                            </td>
                                            {filters.status === 'all' && (
                                                <td className={td}>
                                                    <ProjectBadge status={project.status} />
                                                </td>
                                            )}
                                            <td className={`${td} text-end font-semibold whitespace-nowrap`}>
                                                <Amount value={project.invoiced} />
                                            </td>
                                            <td className={`${td} text-end whitespace-nowrap`}>
                                                <Amount value={project.agreed_price} />
                                            </td>
                                        </Row>
                                    ))}
                                </tbody>
                            </table>
                        }
                        cards={projects.data.map((project) => (
                            <ItemCard key={project.id} href={`/projects/${project.id}`}>
                                <div className="grid gap-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="min-w-0">
                                            <p className="font-semibold break-words">{project.name}</p>
                                            {project.customer_name && (
                                                <p className="text-sm text-muted">{project.customer_name}</p>
                                            )}
                                        </div>
                                        {filters.status === 'all' && <ProjectBadge status={project.status} />}
                                    </div>
                                    <ItemFigures
                                        items={[
                                            [t('projects.invoiced'), <Amount value={project.invoiced} />],
                                            [t('projects.agreed_price'), <Amount value={project.agreed_price} />],
                                        ]}
                                    />
                                </div>
                            </ItemCard>
                        ))}
                    />
                )}

                <Pagination page={projects} />
            </Card>

            <ProjectDialog open={adding} project={null} customers={customers} onClose={() => setAdding(false)} />
        </AppLayout>
    );
}

function Amount({ value }: { value: number | null }) {
    return value === null ? '—' : <Money value={value} compact />;
}

export function ProjectBadge({ status }: { status: ProjectStatus }) {
    const { t } = useLocale();

    return <Badge tone={status === 'active' ? 'success' : 'gray'}>{t(`projects.status.${status}`)}</Badge>;
}

/** The start and end dates, with an ellipsis for an open side; a dash without either. */
export function ProjectDates({ project }: { project: { starts_on: string | null; ends_on: string | null } }) {
    return project.starts_on || project.ends_on ? (
        <>
            <Ltr>{project.starts_on ?? '…'}</Ltr> – <Ltr>{project.ends_on ?? '…'}</Ltr>
        </>
    ) : (
        '—'
    );
}
