import type { LucideIcon } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';

const limit = 50;

/** Lowercase with Arabic-Indic digits as ASCII, so `٠٩١` finds `091`. */
export function searchable(text: string): string {
    return text.toLowerCase().replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/**
 * A type-to-search list. `extra` is an always-available last option (such as "add as a custom line")
 * for the current query.
 */
export function Combobox<T>({
    items,
    matches,
    itemKey,
    renderItem,
    onSelect,
    selectedText = '',
    extra,
    icon: Icon,
    placeholder,
    label,
    empty,
    invalid = false,
    autoFocus,
}: {
    items: T[];
    matches: (item: T, query: string) => boolean;
    itemKey: (item: T) => string | number;
    renderItem: (item: T) => ReactNode;
    onSelect: (item: T) => void;
    /** What the input shows while the user isn't typing. */
    selectedText?: string;
    extra?: (query: string) => { label: ReactNode; select: () => void } | null;
    icon: LucideIcon;
    placeholder: string;
    label: string;
    empty: string;
    invalid?: boolean;
    autoFocus?: boolean;
}) {
    const id = useId();
    const [query, setQuery] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    // -1 until the user types or arrows to an option, so a bare Enter picks nothing by accident.
    const [active, setActive] = useState(-1);

    const terms = searchable(query ?? '')
        .split(/\s+/)
        .filter(Boolean);
    const found = items.filter((item) => terms.every((term) => matches(item, term))).slice(0, limit);
    const custom = query?.trim() ? (extra?.(query.trim()) ?? null) : null;
    const options = [
        ...found.map((item) => ({ key: itemKey(item), label: renderItem(item), select: () => onSelect(item) })),
        ...(custom ? [{ key: 'extra', ...custom }] : []),
    ];

    const choose = (index: number) => {
        options[index]?.select();
        setQuery(null);
        setActive(-1);
        setOpen(false);
    };

    return (
        <div className="relative">
            <Icon
                aria-hidden
                className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted"
            />
            <input
                type="text"
                role="combobox"
                aria-label={label}
                aria-expanded={open}
                aria-controls={`${id}-list`}
                aria-autocomplete="list"
                aria-invalid={invalid || undefined}
                aria-activedescendant={open && active >= 0 && options[active] ? `${id}-${active}` : undefined}
                autoComplete="off"
                autoFocus={autoFocus}
                placeholder={placeholder}
                value={query ?? selectedText}
                onFocus={(event) => {
                    event.target.select();
                    setOpen(true);
                }}
                onBlur={() => {
                    setOpen(false);
                    setQuery(null);
                    setActive(-1);
                }}
                onChange={(event) => {
                    setQuery(event.target.value);
                    setActive(0);
                    setOpen(true);
                }}
                onKeyDown={(event) => {
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                        event.preventDefault();
                        setOpen(true);
                        const count = options.length;
                        setActive((current) => {
                            if (count === 0) return -1;
                            if (current < 0) return event.key === 'ArrowDown' ? 0 : count - 1;
                            return (current + (event.key === 'ArrowDown' ? 1 : -1) + count) % count;
                        });
                    } else if (event.key === 'Enter') {
                        event.preventDefault();
                        if (open && options[active]) {
                            choose(active);
                        }
                    } else if (event.key === 'Escape') {
                        setOpen(false);
                        setQuery(null);
                        setActive(-1);
                    }
                }}
                className={`block min-h-12 w-full rounded-[10px] border bg-surface ps-10 pe-3.5 text-base text-ink outline-none placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/15 dark:bg-white/5 ${invalid ? 'border-danger' : 'border-line'}`}
            />
            {open && (
                <ul
                    id={`${id}-list`}
                    role="listbox"
                    aria-label={label}
                    className="absolute inset-x-0 top-full z-30 mt-1 max-h-80 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
                >
                    {options.length === 0 ? (
                        <li className="px-3 py-3 text-sm text-muted">{empty}</li>
                    ) : (
                        options.map((option, index) => (
                            <li
                                key={option.key}
                                id={`${id}-${index}`}
                                role="option"
                                aria-selected={index === active}
                                // Keep focus in the input so the list doesn't close before the click lands.
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseEnter={() => setActive(index)}
                                onClick={() => choose(index)}
                                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-3 py-1.5 text-sm ${index === active ? 'bg-brand-soft text-brand-text' : ''}`}
                            >
                                {option.label}
                            </li>
                        ))
                    )}
                </ul>
            )}
        </div>
    );
}
