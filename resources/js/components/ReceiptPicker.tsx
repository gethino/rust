import { ExternalLink, FileText, Paperclip, Undo2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { AnchorButton, Button } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { ExpenseRow } from '@/types';

const receiptTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
const maxReceiptBytes = 5 * 1024 * 1024;

/**
 * One optional receipt: the file input always stays in the form so a picked file submits with it;
 * removing the saved receipt sends `remove_receipt=1`, and a newly picked file replaces it either way.
 */
export function ReceiptPicker({
    current,
    error,
    onProblem,
    onPicked,
}: {
    current: ExpenseRow['receipt'];
    error?: string;
    onProblem: (problem: 'receipt_type' | 'receipt_too_big') => void;
    onPicked: () => void;
}) {
    const { t, tMessage } = useLocale();
    const input = useRef<HTMLInputElement>(null);
    const [picked, setPicked] = useState<File | null>(null);
    const [removed, setRemoved] = useState(false);
    const preview = usePreview(picked);

    const clear = () => {
        if (input.current) {
            input.current.value = '';
        }
        setPicked(null);
    };
    const shown = picked
        ? { name: picked.name, image: preview, url: null }
        : current && !removed
          ? { name: t('expenses.receipt'), image: current.kind === 'image' ? current.url : null, url: current.url }
          : null;

    return (
        <fieldset data-tour="expense.receipt" className="grid gap-1.5">
            <legend className="mb-1.5 text-[13px] font-medium">{t('expenses.receipt')}</legend>
            {removed && !picked && <input type="hidden" name="remove_receipt" value="1" />}
            <div className="flex flex-wrap items-center gap-4 rounded-xl border border-dashed border-line p-3">
                {shown && (
                    <span className="flex size-20 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-canvas dark:bg-white/5">
                        {shown.image ? (
                            <img src={shown.image} alt="" className="size-full object-cover" />
                        ) : (
                            <FileText aria-hidden className="size-8 text-muted" />
                        )}
                    </span>
                )}
                <div className="grid min-w-0 flex-1 basis-60 gap-2">
                    <p className="truncate text-sm text-muted">
                        {shown ? (
                            <bdi className="font-medium text-ink">{shown.name}</bdi>
                        ) : removed ? (
                            t('expenses.receipt_removed')
                        ) : (
                            t('expenses.receipt_hint')
                        )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                        <label className="inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-line bg-canvas px-4 text-sm font-medium text-ink hover:bg-line/60 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand dark:bg-white/[0.07]">
                            <Paperclip aria-hidden className="size-4 shrink-0" />
                            {shown ? t('expenses.receipt_replace') : t('expenses.receipt_attach')}
                            <input
                                ref={input}
                                type="file"
                                name="receipt"
                                accept={receiptTypes.join(',')}
                                className="sr-only"
                                onChange={(event) => {
                                    const file = event.target.files?.[0] ?? null;
                                    const problem = !file
                                        ? null
                                        : !receiptTypes.includes(file.type)
                                          ? 'receipt_type'
                                          : file.size > maxReceiptBytes
                                            ? 'receipt_too_big'
                                            : null;
                                    if (problem) {
                                        clear();
                                        onProblem(problem);
                                    } else {
                                        setPicked(file);
                                        onPicked();
                                    }
                                }}
                            />
                        </label>
                        {shown?.url && (
                            <AnchorButton
                                href={shown.url}
                                target="_blank"
                                rel="noopener"
                                variant="secondary"
                                icon={ExternalLink}
                            >
                                {t('expenses.receipt_view')}
                            </AnchorButton>
                        )}
                        {shown && (
                            <Button
                                type="button"
                                variant="ghost"
                                icon={X}
                                onClick={() => (picked ? clear() : setRemoved(true))}
                            >
                                {t('expenses.receipt_remove')}
                            </Button>
                        )}
                        {removed && !picked && (
                            <Button type="button" variant="ghost" icon={Undo2} onClick={() => setRemoved(false)}>
                                {t('expenses.receipt_undo')}
                            </Button>
                        )}
                    </div>
                </div>
            </div>
            {shown && <p className="text-xs text-muted">{t('expenses.receipt_hint')}</p>}
            {error && <span className="text-sm text-danger-text">{tMessage(error)}</span>}
        </fieldset>
    );
}

/** An object URL to preview a picked image, revoked when the file changes. */
function usePreview(file: File | null) {
    const [url, setUrl] = useState<string | null>(null);

    useEffect(() => {
        if (!file || !file.type.startsWith('image/')) {
            setUrl(null);
            return;
        }
        const objectUrl = URL.createObjectURL(file);
        setUrl(objectUrl);

        return () => URL.revokeObjectURL(objectUrl);
    }, [file]);

    return url;
}
