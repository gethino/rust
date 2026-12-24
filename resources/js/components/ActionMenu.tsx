import { Link } from '@inertiajs/react';
import { EllipsisVertical, type LucideIcon } from 'lucide-react';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';

import { useLocale } from '@/lib/i18n';

export interface ActionMenuItem {
    label: string;
    icon: LucideIcon;
    /** Visits this page; otherwise `onSelect` runs. */
    href?: string;
    onSelect?: () => void;
    danger?: boolean;
}

/** A three-dot button that opens a short list of actions, for the ones that don't need a button of their own. */
export function ActionMenu({ items, tour }: { items: ActionMenuItem[]; tour?: string }) {
    const { t } = useLocale();
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (!open) {
            return;
        }

        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const escape = (event: globalThis.KeyboardEvent) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);

        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    const moveFocus = (event: KeyboardEvent<HTMLDivElement>) => {
        const entries = [...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
        const current = entries.indexOf(document.activeElement as HTMLElement);
        const targets: Partial<Record<string, number>> = {
            ArrowDown: (current + 1) % entries.length,
            ArrowUp: (current - 1 + entries.length) % entries.length,
            Home: 0,
            End: entries.length - 1,
        };
        const next = targets[event.key];

        if (next !== undefined) {
            event.preventDefault();
            entries[next]?.focus();
        }
    };

    if (items.length === 0) {
        return null;
    }

    const row =
        'flex min-h-11 w-full items-center gap-3 rounded-lg px-3 text-start text-sm font-medium hover:bg-canvas focus-visible:bg-canvas focus-visible:outline-none dark:hover:bg-white/5';

    return (
        <div ref={root} data-tour={tour} className="relative">
            <button
                type="button"
                aria-label={t('app.more')}
                title={t('app.more')}
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen(!open)}
                className="inline-flex size-11 items-center justify-center rounded-[10px] border border-line bg-canvas text-ink hover:bg-line/60 dark:bg-white/[0.07]"
            >
                <EllipsisVertical aria-hidden className="size-5" />
            </button>
            {open && (
                <div
                    role="menu"
                    onKeyDown={moveFocus}
                    className="absolute end-0 top-full z-20 mt-2 grid w-56 max-w-[calc(100vw-2rem)] gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-lg"
                >
                    {items.map(({ label, icon: Icon, href, onSelect, danger }) => {
                        const className = `${row} ${danger ? 'text-danger-text' : ''}`;
                        const content = (
                            <>
                                <Icon aria-hidden className="size-4 shrink-0" />
                                {label}
                            </>
                        );

                        return href ? (
                            <Link key={label} role="menuitem" href={href} className={className}>
                                {content}
                            </Link>
                        ) : (
                            <button
                                key={label}
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                    setOpen(false);
                                    onSelect?.();
                                }}
                                className={className}
                            >
                                {content}
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
