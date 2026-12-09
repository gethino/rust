import { Check, ChevronDown } from 'lucide-react';
import {
    type ChangeEvent,
    type ComponentProps,
    Children,
    isValidElement,
    type KeyboardEvent,
    type ReactNode,
    useId,
    useRef,
    useState,
} from 'react';
import { createPortal } from 'react-dom';

import { usePortalRoot } from '@/components/PortalRoot';

import { useFloating } from '@/components/useFloating';
import { useLocale } from '@/lib/i18n';

const field =
    'flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-line bg-surface px-3.5 text-start text-base text-ink outline-none focus:border-brand focus:ring-3 focus:ring-brand/15 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-white/5';

interface Choice {
    value: string;
    label: ReactNode;
    disabled: boolean;
}

/** The `<option>` children, so `Select` takes the same markup as the native element it replaces. */
function choicesOf(children: ReactNode): Choice[] {
    return Children.toArray(children).flatMap((child) =>
        isValidElement<ComponentProps<'option'>>(child) && child.type === 'option'
            ? [
                  {
                      value: String(
                          child.props.value ?? (typeof child.props.children === 'string' ? child.props.children : ''),
                      ),
                      label: child.props.children,
                      disabled: Boolean(child.props.disabled),
                  },
              ]
            : [],
    );
}

/**
 * A themed replacement for `<select>`: the same props and `<option>` children, a hidden input so forms submit it,
 * and a list that floats above the page (so cards never clip it) and opens above the field when there's no room
 * below. With `trigger`, the button shows that instead of the chosen option and takes `className` as its look.
 */
export function Select({
    children,
    value,
    defaultValue,
    onChange,
    name,
    disabled,
    className,
    trigger,
    id,
    'aria-label': ariaLabel,
}: Pick<ComponentProps<'select'>, 'children' | 'value' | 'defaultValue' | 'onChange' | 'name' | 'disabled' | 'id'> & {
    className?: string;
    'aria-label'?: string;
    trigger?: ReactNode;
}) {
    const { dir } = useLocale();
    const listId = useId();
    const button = useRef<HTMLButtonElement>(null);
    const choices = choicesOf(children);
    const [own, setOwn] = useState(String(defaultValue ?? choices[0]?.value ?? ''));
    const current = value === undefined ? own : String(value);
    const selected = choices.find((choice) => choice.value === current);
    const [open, setOpen] = useState(false);
    const [active, setActive] = useState(-1);
    const portalRoot = usePortalRoot();
    const place = useFloating(button, open, dir);

    const choose = (choice: Choice) => {
        if (choice.disabled) {
            return;
        }
        setOpen(false);
        if (choice.value === current) {
            return;
        }
        setOwn(choice.value);
        const target = { value: choice.value, name: name ?? '' };
        onChange?.({ target, currentTarget: target } as unknown as ChangeEvent<HTMLSelectElement>);
    };

    const onKeyDown = (event: KeyboardEvent) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            const step = event.key === 'ArrowDown' ? 1 : -1;
            if (!open) {
                setOpen(true);
                setActive(
                    Math.max(
                        0,
                        choices.findIndex((choice) => choice.value === current),
                    ),
                );
            } else {
                setActive((index) => (index + step + choices.length) % choices.length);
            }
        } else if (event.key === 'Enter' && open) {
            event.preventDefault();
            if (choices[active]) {
                choose(choices[active]);
            }
        } else if (event.key === 'Escape' && open) {
            event.stopPropagation();
            setOpen(false);
        }
    };

    return (
        <>
            {name && <input type="hidden" name={name} value={current} disabled={disabled} />}
            <button
                ref={button}
                id={id}
                type="button"
                disabled={disabled}
                role="combobox"
                aria-label={ariaLabel}
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-controls={listId}
                onClick={() => {
                    setActive(
                        Math.max(
                            0,
                            choices.findIndex((choice) => choice.value === current),
                        ),
                    );
                    setOpen(!open);
                }}
                onKeyDown={onKeyDown}
                onBlur={() => setOpen(false)}
                className={trigger ? className : `${field} ${className ?? ''}`}
            >
                {trigger ?? (
                    <>
                        <span className="truncate">{selected?.label}</span>
                        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
                    </>
                )}
            </button>
            {open &&
                createPortal(
                    <ul
                        id={listId}
                        role="listbox"
                        dir={dir}
                        style={place}
                        className="z-50 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-lg"
                    >
                        {choices.map((choice, index) => (
                            <li
                                key={choice.value}
                                role="option"
                                aria-selected={choice.value === current}
                                aria-disabled={choice.disabled || undefined}
                                // Keep focus on the button so its blur doesn't close the list before the click lands.
                                onMouseDown={(event) => event.preventDefault()}
                                onMouseEnter={() => setActive(index)}
                                onClick={() => choose(choice)}
                                className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-1.5 text-sm ${index === active ? 'bg-brand-soft text-brand-text' : ''} ${choice.value === current ? 'font-semibold' : ''} ${choice.disabled ? 'cursor-not-allowed opacity-50' : ''}`}
                            >
                                <span className="truncate">{choice.label}</span>
                                {choice.value === current && <Check aria-hidden className="size-4 shrink-0" />}
                            </li>
                        ))}
                    </ul>,
                    portalRoot ?? document.body,
                )}
        </>
    );
}
