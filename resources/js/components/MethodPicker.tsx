import { Banknote, CreditCard, FileText, Landmark, type LucideIcon, MoreHorizontal } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { useLocale } from '@/lib/i18n';
import type { PaymentMethod } from '@/types';

const everyday: PaymentMethod[] = ['cash', 'card'];

export const methodIcons: Record<PaymentMethod, LucideIcon> = {
    cash: Banknote,
    card: CreditCard,
    cheque: FileText,
    bank_transfer: Landmark,
};

/** Every method shows when there is room for it; in a narrow space the less common ones fold into a three-dots menu. */
export function MethodPicker({ methods, error }: { methods: PaymentMethod[]; error?: string }) {
    const { t, tMessage } = useLocale();
    const [method, setMethod] = useState<PaymentMethod>(methods[0] ?? 'cash');
    const [open, setOpen] = useState(false);
    const root = useRef<HTMLDivElement>(null);
    const hidden = methods.filter((candidate) => !everyday.includes(candidate));
    const other = hidden.includes(method);
    const cell =
        'min-h-11 flex-1 cursor-pointer items-center justify-center gap-1 rounded-lg px-2 text-center text-sm font-medium';

    useEffect(() => {
        if (!open) {
            return;
        }
        const outside = (event: PointerEvent) => {
            if (!root.current?.contains(event.target as Node)) {
                setOpen(false);
            }
        };
        const escape = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('pointerdown', outside);
        document.addEventListener('keydown', escape);

        return () => {
            document.removeEventListener('pointerdown', outside);
            document.removeEventListener('keydown', escape);
        };
    }, [open]);

    return (
        <fieldset className="@container grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium">{t('payments.method')}</legend>
            <input type="hidden" name="method" value={method} />
            <div
                ref={root}
                className="relative flex gap-1 rounded-[10px] border border-line bg-canvas p-0.5 dark:bg-white/5"
            >
                {[...methods.filter((candidate) => !hidden.includes(candidate)), ...hidden].map((candidate) => (
                    <button
                        key={candidate}
                        type="button"
                        aria-pressed={method === candidate}
                        onClick={() => setMethod(candidate)}
                        className={`${cell} ${hidden.includes(candidate) ? 'hidden @md:flex' : 'flex'} ${method === candidate ? 'bg-surface text-brand-text shadow-sm' : 'text-muted'}`}
                    >
                        <MethodIcon method={candidate} />
                        {t(`payments.method.${candidate}`)}
                    </button>
                ))}
                {hidden.length > 0 && (
                    <>
                        <button
                            type="button"
                            aria-haspopup="menu"
                            aria-expanded={open}
                            aria-label={t('app.more')}
                            title={t('app.more')}
                            onClick={() => setOpen(!open)}
                            className={`${cell} flex @md:hidden ${other ? 'bg-surface text-brand-text shadow-sm' : 'text-muted'}`}
                        >
                            {other ? t(`payments.method.${method}`) : <MoreHorizontal aria-hidden className="size-5" />}
                        </button>
                        {open && (
                            <div
                                role="menu"
                                className="absolute end-0 top-full z-20 @md:hidden mt-1 grid min-w-44 gap-0.5 rounded-xl border border-line bg-surface p-1 shadow-lg"
                            >
                                {hidden.map((candidate) => (
                                    <button
                                        key={candidate}
                                        type="button"
                                        role="menuitemradio"
                                        aria-checked={method === candidate}
                                        onClick={() => {
                                            setMethod(candidate);
                                            setOpen(false);
                                        }}
                                        className={`flex min-h-11 items-center gap-2 rounded-lg px-3 text-start text-sm hover:bg-canvas dark:hover:bg-white/5 ${method === candidate ? 'font-semibold text-brand-text' : ''}`}
                                    >
                                        <MethodIcon method={candidate} />
                                        {t(`payments.method.${candidate}`)}
                                    </button>
                                ))}
                            </div>
                        )}
                    </>
                )}
            </div>
            {error && <span className="text-sm text-danger-text">{tMessage(error)}</span>}
        </fieldset>
    );
}

export function MethodIcon({ method }: { method: PaymentMethod }) {
    const Icon = methodIcons[method];

    return <Icon aria-hidden className="size-4 shrink-0" />;
}
