import { Field, Select } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { ProjectOption } from '@/types';

/**
 * Chooses the project an invoice or expense belongs to: active ones, plus the one it is already in. The customer's own
 * projects come first. Renders nothing when there is nothing to choose, so nothing is submitted either.
 */
export function ProjectField({
    projects,
    current,
    customerId = null,
    name,
    value,
    defaultValue,
    onChange,
    error,
}: {
    projects: ProjectOption[];
    /** The project the record is saved in, offered even once completed. */
    current: number | null;
    customerId?: number | null;
    name?: string;
    value?: number | null;
    defaultValue?: number | null;
    onChange?: (id: number | null) => void;
    error?: string;
}) {
    const { t } = useLocale();
    const choices = projects.filter((project) => project.status === 'active' || project.id === current);
    const own = (project: ProjectOption) => customerId !== null && project.customer_id === customerId;
    const ordered = [...choices.filter(own), ...choices.filter((project) => !own(project))];

    if (choices.length === 0) {
        return null;
    }

    return (
        <Field label={t('projects.project')} error={error}>
            <Select
                name={name}
                aria-label={t('projects.project')}
                value={value === undefined ? undefined : String(value ?? '')}
                defaultValue={String(defaultValue ?? '')}
                onChange={(event) => onChange?.(Number(event.target.value) || null)}
            >
                <option value="">{t('projects.none')}</option>
                {ordered.map((project) => (
                    <option key={project.id} value={project.id}>
                        {project.name}
                    </option>
                ))}
            </Select>
        </Field>
    );
}

/** Narrows a list to one project; hidden while the company has none or the member can't see them. */
export function ProjectFilter({
    projects,
    value,
    onChange,
}: {
    projects: ProjectOption[];
    value: number | null;
    onChange: (id: number | null) => void;
}) {
    const { t } = useLocale();

    if (projects.length === 0) {
        return null;
    }

    return (
        <div className="min-w-0 flex-1 basis-40 sm:w-52 sm:flex-none">
            <Select
                aria-label={t('projects.project')}
                value={String(value ?? '')}
                onChange={(event) => onChange(Number(event.target.value) || null)}
            >
                <option value="">{t('projects.all')}</option>
                {projects.map((project) => (
                    <option key={project.id} value={project.id}>
                        {project.name}
                    </option>
                ))}
            </Select>
        </div>
    );
}
