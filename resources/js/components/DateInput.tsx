import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { type ChangeEvent, type ComponentProps, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { usePortalRoot } from '@/components/PortalRoot';

import { useFloating } from '@/components/useFloating';
import { formatMonth } from '@/lib/dates';
import { useLocale } from '@/lib/i18n';

const field =
    'flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3.5 text-base text-ink outline-none focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white/5';

const iso = (year: number, month: number, day: number) =>
    `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

const parse = (value: string): [number, number, number] | null => {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);

    return match ? [Number(match[1]), Number(match[2]) - 1, Number(match[3])] : null;
};

/**
 * A themed `type="date"` input: same props and ISO `YYYY-MM-DD` values, a hidden input for forms, and a month
 * grid that opens right under the field. Days outside `min`/`max` are disabled; an optional date can be cleared.
 */
export function DateInput({
    name,
    value,
    defaultValue,
    onChange,
    min,
    max,
    required,
    disabled,
    id,
}: Pick<
    ComponentProps<'input'>,
    'name' | 'value' | 'defaultValue' | 'onChange' | 'min' | 'max' | 'required' | 'disabled' | 'id'
>) {
    const { t, locale, dir } = useLocale();
    const button = useRef<HTMLButtonElement>(null);
    const [own, setOwn] = useState(String(defaultValue ?? ''));
    const current = value === undefined ? own : String(value);
    const chosen = parse(current);
    const now = new Date();
    const today = iso(now.getFullYear(), now.getMonth(), now.getDate());
    const [open, setOpen] = useState(false);
    const [view, setView] = useState<[number, number]>([0, 0]);
    const portalRoot = usePortalRoot();
    const place = useFloating(button, open, dir, 288, 332);

    const show = () => {
        const [year, month] = chosen ?? parse(today)!;
        setView([year, month]);
        setOpen(!open);
    };
    const pick = (next: string) => {
        setOpen(false);
        setOwn(next);
        const target = { value: next, name: name ?? '' };
        onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLInputElement>);
    };

    const [year, month] = view;
    const weekStart = locale === 'ar' ? 6 : 0;
    const lead = (new Date(Date.UTC(year, month, 1)).getUTCDay() - weekStart + 7) % 7;
    const days = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const cells = [...Array<null>(lead).fill(null), ...Array.from({ length: days }, (_, index) => index + 1)];
    const weekdays = Array.from({ length: 7 }, (_, index) =>
        new Intl.DateTimeFormat(locale, { weekday: 'narrow', timeZone: 'UTC' }).format(
            new Date(Date.UTC(2024, 0, 6 + weekStart + index)),
        ),
    );
    const step = (by: number) => {
        const moved = new Date(Date.UTC(year, month + by, 1));
        setView([moved.getUTCFullYear(), moved.getUTCMonth()]);
    };
    const Previous = dir === 'rtl' ? ChevronRight : ChevronLeft;
    const Next = dir === 'rtl' ? ChevronLeft : ChevronRight;

    return (
        <>
            {name && <input type="hidden" name={name} value={current} disabled={disabled} />}
            <button
                ref={button}
                id={id}
                type="button"
                disabled={disabled}
                aria-haspopup="dialog"
                aria-expanded={open}
                onClick={show}
                onBlur={() => setOpen(false)}
                onKeyDown={(event) => event.key === 'Escape' && open && (event.stopPropagation(), setOpen(false))}
                className={field}
            >
                <bdi dir="ltr" className="tabular-nums">
                    {current || '—'}
                </bdi>
                <CalendarDays aria-hidden className="size-[18px] shrink-0 text-muted" />
            </button>
            {open &&
                createPortal(
                    <div
                        role="dialog"
                        dir={dir}
                        style={place}
                        // Keep focus on the field so its blur doesn't close the calendar before a click lands.
                        onMouseDown={(event) => event.preventDefault()}
                        className="z-50 w-72 overflow-y-auto rounded-xl border border-line bg-surface p-3 shadow-lg"
                    >
                        <div className="mb-2 flex items-center justify-between">
                            <button
                                type="button"
                                aria-label={t('app.previous')}
                                onClick={() => step(-1)}
                                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                            >
                                <Previous aria-hidden className="size-4" />
                            </button>
                            <p className="text-sm font-semibold">
                                {formatMonth(`${year}-${String(month + 1).padStart(2, '0')}`, locale, 'with-year')}
                            </p>
                            <button
                                type="button"
                                aria-label={t('app.next')}
                                onClick={() => step(1)}
                                className="grid size-9 place-items-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                            >
                                <Next aria-hidden className="size-4" />
                            </button>
                        </div>
                        <div className="grid grid-cols-7 gap-0.5 text-center text-xs">
                            {weekdays.map((weekday, index) => (
                                <span key={index} className="py-1 text-muted">
                                    {weekday}
                                </span>
                            ))}
                            {cells.map((day, index) => {
                                if (day === null) {
                                    return <span key={`blank-${index}`} />;
                                }
                                const date = iso(year, month, day);
                                const blocked = (min !== undefined && date < min) || (max !== undefined && date > max);

                                return (
                                    <button
                                        key={date}
                                        type="button"
                                        disabled={blocked}
                                        onClick={() => pick(date)}
                                        className={`grid size-9 place-items-center rounded-lg text-sm tabular-nums disabled:opacity-30 ${date === current ? 'bg-brand font-semibold text-white' : date === today ? 'font-semibold text-brand-text hover:bg-brand-soft' : 'hover:bg-canvas dark:hover:bg-white/5'}`}
                                    >
                                        {day}
                                    </button>
                                );
                            })}
                        </div>
                        <div className="mt-2 flex items-center justify-between border-t border-line pt-2 text-sm">
                            <button
                                type="button"
                                disabled={(min !== undefined && today < min) || (max !== undefined && today > max)}
                                onClick={() => pick(today)}
                                className="rounded-lg px-2 py-1.5 font-medium text-brand-text hover:bg-brand-soft disabled:opacity-40"
                            >
                                {t('app.today')}
                            </button>
                            {!required && current && (
                                <button
                                    type="button"
                                    onClick={() => pick('')}
                                    className="rounded-lg px-2 py-1.5 text-muted hover:bg-canvas hover:text-ink"
                                >
                                    {t('app.clear')}
                                </button>
                            )}
                        </div>
                    </div>,
                    portalRoot ?? document.body,
                )}
        </>
    );
}
