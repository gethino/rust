export function Toggle({
    name,
    value,
    label,
    defaultChecked,
    disabled,
}: {
    name: string;
    value: string;
    label: string;
    defaultChecked?: boolean;
    disabled?: boolean;
}) {
    return (
        <label className="flex min-h-11 items-center justify-between gap-4 py-1">
            <span className="text-sm">{label}</span>
            <input
                type="checkbox"
                name={name}
                value={value}
                defaultChecked={defaultChecked}
                disabled={disabled}
                className="peer sr-only"
            />
            <span
                aria-hidden
                className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-brand peer-disabled:opacity-50 peer-focus-visible:outline-2 peer-focus-visible:outline-brand after:absolute after:inset-y-1 after:start-1 after:size-5 after:rounded-full after:bg-white after:transition-all peer-checked:after:start-6"
            />
        </label>
    );
}
