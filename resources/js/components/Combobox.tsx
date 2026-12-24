import { type LucideIcon, Plus, X } from 'lucide-react';
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { usePortalRoot } from '@/components/PortalRoot';

import { nameCase } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

const limit = 50;

/** Lowercase with Arabic-Indic digits as ASCII, so `٠٩١` finds `091`. */
export function searchable(text: string): string {
    return text.toLowerCase().replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));
}

/** Where the open list goes: under the input, or above it when the screen has no room below. */
function useListPosition(input: React.RefObject<HTMLInputElement | null>, open: boolean) {
    const [style, setStyle] = useState<React.CSSProperties>({ position: 'fixed' });

    useLayoutEffect(() => {
        if (!open) return;

        const place = () => {
            const box = input.current?.getBoundingClientRect();
            if (!box) return;

            const below = window.innerHeight - box.bottom - 12;
            const above = box.top - 12;
            const flip = below < 200 && above > below;

            setStyle({
                position: 'fixed',
                left: box.left,
                width: box.width,
                maxHeight: Math.min(320, flip ? above : below),
                ...(flip ? { bottom: window.innerHeight - box.top + 4 } : { top: box.bottom + 4 }),
            });
        };

        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);

        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [input, open]);

    return style;
}

/**
 * A type-to-search list. `onCreate` offers to create what was typed. `extra` is an always-available last option (such as "add as a custom line")
 * for the current query. With `text`, it is a free-text field with suggestions: typing calls `onText`, and
 * choosing a suggestion calls `onSelect`. The list floats above the page, so cards never clip it.
 */
export function Combobox<T>({
    items,
    matches,
    itemKey,
    renderItem,
    onSelect,
    selectedText = '',
    extra,
    onCreate,
    nameOf,
    icon: Icon,
    placeholder,
    label,
    empty,
    invalid = false,
    autoFocus,
    text,
    onText,
    name,
    maxLength,
    compact = false,
}: {
    items: T[];
    matches: (item: T, query: string) => boolean;
    itemKey: (item: T) => string | number;
    renderItem: (item: T) => ReactNode;
    onSelect: (item: T) => void;
    /** What the input shows while the user isn't typing. */
    selectedText?: string;
    extra?: (query: string) => { label: ReactNode; select: () => void } | null;
    /** Left out for people who may not create these. */
    onCreate?: (name: string) => void;
    /** An item's name, so creating isn't offered for one that exists. */
    nameOf?: (item: T) => string;
    icon?: LucideIcon;
    placeholder: string;
    label: string;
    empty: string;
    invalid?: boolean;
    autoFocus?: boolean;
    /** Free-text mode: the field's text, kept by the caller. */
    text?: string;
    onText?: (text: string) => void;
    name?: string;
    maxLength?: number;
    /** The 44px height of other fields, instead of the 48px search height. */
    compact?: boolean;
}) {
    const id = useId();
    const { dir, t } = useLocale();
    const input = useRef<HTMLInputElement>(null);
    const free = text !== undefined;
    const [query, setQuery] = useState<string | null>(null);
    const [open, setOpen] = useState(false);
    const portalRoot = usePortalRoot();
    const listStyle = useListPosition(input, open);
    // -1 until the user types or arrows to an option, so a bare Enter picks nothing by accident.
    const [active, setActive] = useState(-1);

    const typed = free ? text : query;
    const terms = searchable(typed ?? '')
        .split(/\s+/)
        .filter(Boolean);
    const found = items.filter((item) => terms.every((term) => matches(item, term))).slice(0, limit);
    const custom = typed?.trim() ? (extra?.(typed.trim()) ?? null) : null;
    const wanted = typed?.trim() ?? '';
    // Not offered for a name that already exists, which would make a twin of it.
    const create = onCreate && wanted && !items.some((item) => searchable(nameOf?.(item) ?? '') === searchable(wanted));
    const options = [
        ...found.map((item) => ({ key: itemKey(item), label: renderItem(item), select: () => onSelect(item) })),
        ...(create
            ? [
                  {
                      key: 'create',
                      label: (
                          <span className="flex min-w-0 items-center gap-2 font-medium text-brand-text">
                              <Plus aria-hidden className="size-4 shrink-0" />
                              <span className="truncate">{t('app.create_named', { text: wanted })}</span>
                          </span>
                      ),
                      select: () => onCreate(wanted),
                  },
              ]
            : []),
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
            {Icon && (
                <Icon
                    aria-hidden
                    className="pointer-events-none absolute start-3.5 top-1/2 size-[18px] -translate-y-1/2 text-muted"
                />
            )}
            <input
                ref={input}
                name={name}
                maxLength={maxLength}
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
                value={free ? text : (query ?? selectedText)}
                onFocus={(event) => {
                    if (!free) event.target.select();
                    setOpen(true);
                }}
                onBlur={() => {
                    setOpen(false);
                    setQuery(null);
                    setActive(-1);
                }}
                onChange={(event) => {
                    if (free) {
                        onText?.(event.target.value);
                    } else {
                        setQuery(event.target.value);
                    }
                    setActive(free ? -1 : 0);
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
                className={`block ${compact ? 'min-h-11' : 'min-h-12'} w-full rounded-[10px] border bg-surface ${Icon ? 'ps-10 pe-3.5' : 'px-3.5'} text-base text-ink outline-none placeholder:text-muted focus:border-brand focus:ring-3 focus:ring-brand/15 dark:bg-white/5 ${invalid ? 'border-danger' : 'border-line'}`}
            />
            {open &&
                !(free && options.length === 0) &&
                createPortal(
                    <ul
                        id={`${id}-list`}
                        role="listbox"
                        aria-label={label}
                        dir={dir}
                        style={listStyle}
                        className="z-50 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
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
                    </ul>,
                    portalRoot ?? document.body,
                )}
        </div>
    );
}

/** A free-text field that suggests values already in use, such as categories; typing a new value is fine. */
export function SuggestInput({
    name,
    defaultValue = '',
    suggestions,
    maxLength,
    label,
    placeholder = '',
    caseNames = false,
}: {
    name: string;
    defaultValue?: string;
    suggestions: string[];
    maxLength?: number;
    label: string;
    placeholder?: string;
    /** Show English names in Sentence Case as they are typed. */
    caseNames?: boolean;
}) {
    const [text, setText] = useState(defaultValue);
    // A value picked from the list is held as a pill rather than text: it can only be removed, not edited.
    const [chosen, setChosen] = useState(defaultValue !== '' && suggestions.includes(defaultValue));
    const box = useRef<HTMLDivElement>(null);
    const change = (value: string) => setText(caseNames ? nameCase(value) : value);
    const pick = (value: string) => {
        change(value);
        setChosen(true);
    };
    const clear = () => {
        setText('');
        setChosen(false);
        requestAnimationFrame(() => box.current?.querySelector('input')?.focus());
    };

    if (chosen) {
        return (
            <div ref={box} className="flex min-h-11 items-center">
                <input type="hidden" name={name} value={text} />
                <span className="inline-flex max-w-full items-center gap-1 rounded-full bg-brand-soft py-1 ps-3 pe-1 text-sm font-semibold text-brand-text">
                    <span className="truncate">{text}</span>
                    <button
                        type="button"
                        aria-label={`${label}: ×`}
                        onClick={clear}
                        className="inline-flex size-6 shrink-0 items-center justify-center rounded-full hover:bg-brand/15"
                    >
                        <X aria-hidden className="size-3.5" />
                    </button>
                </span>
            </div>
        );
    }

    return (
        <div ref={box}>
            <Combobox
                compact
                items={suggestions}
                matches={(suggestion, term) => searchable(suggestion).includes(term)}
                itemKey={(suggestion) => suggestion}
                renderItem={(suggestion) => <span className="truncate">{suggestion}</span>}
                text={text}
                onText={change}
                onSelect={pick}
                name={name}
                maxLength={maxLength}
                label={label}
                placeholder={placeholder}
                empty=""
            />
        </div>
    );
}
