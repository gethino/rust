import { useForm } from '@inertiajs/react';
import { Check, Plus, Trash2 } from 'lucide-react';

import { confirmAction } from '@/components/ConfirmDialog';
import { td, th } from '@/components/ListView';
import { Button, Card, IconButton, Input } from '@/components/ui';
import SettingsLayout from '@/layouts/SettingsLayout';
import { useLocale } from '@/lib/i18n';
import type { Unit } from '@/types';

/** Two name fields side by side with the actions underneath, instead of a table too wide for a phone. */
const phoneCard = 'max-sm:grid max-sm:grid-cols-2 max-sm:border-t max-sm:border-line';

interface UnitRow extends Unit {
    /** Products and invoice lines using it; a unit in use can be renamed but not deleted. */
    uses: number;
}

export default function Units({ units }: { units: UnitRow[] }) {
    const { t } = useLocale();

    return (
        <SettingsLayout title={t('units.title')} subtitle={t('units.subtitle')}>
            <Card flush tour="unit.list">
                <div className="overflow-x-auto lg:overflow-x-clip">
                    <table className="w-full text-sm sm:min-w-[32rem] max-sm:block">
                        <thead className="max-sm:hidden">
                            <tr>
                                <th className={`${th} text-start`}>{t('units.name_ar')}</th>
                                <th className={`${th} text-start`}>{t('units.name_en')}</th>
                                <th className={`${th} hidden text-end sm:table-cell`}>{t('units.uses')}</th>
                                <th className={th}>
                                    <span className="sr-only">{t('app.actions')}</span>
                                </th>
                            </tr>
                        </thead>
                        <tbody className="max-sm:block">
                            {units.map((unit) => (
                                <UnitRowForm key={unit.id} unit={unit} />
                            ))}
                            <NewUnitRow />
                        </tbody>
                    </table>
                </div>
            </Card>
            <p className="text-sm text-muted">{t('units.hint')}</p>
        </SettingsLayout>
    );
}

function UnitRowForm({ unit }: { unit: UnitRow }) {
    const { t, unitName } = useLocale();
    const form = useForm({ name_ar: unit.name_ar, name_en: unit.name_en });
    const save = () =>
        form.put(`/settings/units/${unit.id}`, {
            preserveScroll: true,
            onSuccess: () => form.setDefaults(),
        });

    return (
        <tr className={phoneCard}>
            <NameCells form={form} onSubmit={save} />
            <td className={`${td} hidden text-end text-muted tabular-nums sm:table-cell`}>{unit.uses}</td>
            <td
                className={`${td} w-px whitespace-nowrap max-sm:col-span-2 max-sm:w-auto max-sm:border-t-0 max-sm:pt-0`}
            >
                <div className="flex justify-end gap-1">
                    <IconButton
                        icon={Check}
                        label={t('app.save')}
                        disabled={!form.isDirty || form.processing}
                        onClick={save}
                        className="text-brand-text enabled:hover:bg-brand-soft"
                    />
                    <IconButton
                        icon={Trash2}
                        label={unit.uses > 0 ? t('units.in_use', { count: unit.uses }) : t('app.delete')}
                        disabled={unit.uses > 0}
                        onClick={() =>
                            confirmAction(
                                t('units.delete_confirm', { name: unitName(unit) }),
                                () => form.delete(`/settings/units/${unit.id}`, { preserveScroll: true }),
                                { confirmLabel: t('app.delete'), danger: true },
                            )
                        }
                        className="enabled:hover:bg-danger-soft enabled:hover:text-danger-text disabled:opacity-40"
                    />
                </div>
            </td>
        </tr>
    );
}

/** The last row: type both names and press Add, like filling in a blank line of the table. */
function NewUnitRow() {
    const { t } = useLocale();
    const form = useForm({ name_ar: '', name_en: '' });
    const add = () =>
        form.post('/settings/units', {
            preserveScroll: true,
            onSuccess: () => form.reset(),
        });

    return (
        <tr data-tour="unit.add" className={`bg-canvas/60 dark:bg-white/5 ${phoneCard}`}>
            <NameCells form={form} onSubmit={add} placeholder />
            <td className={`${td} hidden sm:table-cell`} />
            <td
                className={`${td} w-px whitespace-nowrap max-sm:col-span-2 max-sm:w-auto max-sm:border-t-0 max-sm:pt-0`}
            >
                <div className="flex justify-end">
                    <Button
                        type="button"
                        icon={Plus}
                        disabled={form.processing || !form.data.name_ar.trim() || !form.data.name_en.trim()}
                        onClick={add}
                    >
                        {t('units.add')}
                    </Button>
                </div>
            </td>
        </tr>
    );
}

function NameCells({
    form,
    onSubmit,
    placeholder = false,
}: {
    form: ReturnType<typeof useForm<{ name_ar: string; name_en: string }>>;
    onSubmit: () => void;
    placeholder?: boolean;
}) {
    const { t, tMessage } = useLocale();
    const enter = (event: React.KeyboardEvent) => {
        if (event.key === 'Enter') {
            event.preventDefault();
            onSubmit();
        }
    };

    return (
        <>
            <td className={`${td} max-sm:border-t-0 max-sm:px-2 max-sm:py-3`}>
                <Input
                    value={form.data.name_ar}
                    onChange={(event) => form.setData('name_ar', event.target.value)}
                    onKeyDown={enter}
                    aria-label={t('units.name_ar')}
                    aria-invalid={form.errors.name_ar ? true : undefined}
                    placeholder={placeholder ? t('units.name_ar') : undefined}
                    maxLength={50}
                />
                {form.errors.name_ar && (
                    <p className="mt-1 text-xs text-danger-text">{tMessage(form.errors.name_ar)}</p>
                )}
            </td>
            <td className={`${td} max-sm:border-t-0 max-sm:px-2 max-sm:py-3`}>
                <Input
                    value={form.data.name_en}
                    onChange={(event) => form.setData('name_en', event.target.value)}
                    onKeyDown={enter}
                    aria-label={t('units.name_en')}
                    aria-invalid={form.errors.name_en ? true : undefined}
                    placeholder={placeholder ? t('units.name_en') : undefined}
                    dir="ltr"
                    maxLength={50}
                />
                {form.errors.name_en && (
                    <p className="mt-1 text-xs text-danger-text">{tMessage(form.errors.name_en)}</p>
                )}
            </td>
        </>
    );
}
