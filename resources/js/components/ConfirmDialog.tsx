import { AlertTriangle, Info } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Button } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

interface Request {
    message: string;
    onConfirm?: () => void;
    confirmLabel?: string;
    danger: boolean;
}

let show: ((request: Request) => void) | null = null;

/** Ask before an action runs, in the app's own dialog; `onConfirm` runs only when the person agrees. */
export function confirmAction(
    message: string,
    onConfirm: () => void,
    options: { confirmLabel?: string; danger?: boolean } = {},
) {
    show?.({ message, onConfirm, confirmLabel: options.confirmLabel, danger: options.danger ?? false });
}

/** Tell the person something that needs their eyes, with a single close button. */
export function notify(message: string) {
    show?.({ message, danger: false });
}

/** Renders the dialog behind `confirmAction` and `notify`; mount once in a layout. */
export function ConfirmHost() {
    const { t } = useLocale();
    const dialog = useRef<HTMLDialogElement>(null);
    const [request, setRequest] = useState<Request | null>(null);

    useEffect(() => {
        show = (next) => {
            setRequest(next);
            dialog.current?.showModal();
        };

        return () => {
            show = null;
        };
    }, []);

    const close = () => dialog.current?.close();
    const Icon = request?.danger ? AlertTriangle : Info;

    return (
        <dialog
            ref={dialog}
            onClose={() => setRequest(null)}
            onClick={(event) => event.target === dialog.current && close()}
            className="m-auto w-[min(26rem,calc(100%-2rem))] rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
        >
            {request && (
                <div className="grid gap-5 p-5">
                    <div className="flex items-start gap-3">
                        <span
                            aria-hidden
                            className={`grid size-10 shrink-0 place-items-center rounded-full ${request.danger ? 'bg-danger-soft text-danger-text' : 'bg-canvas text-muted dark:bg-white/10'}`}
                        >
                            <Icon className="size-5" />
                        </span>
                        <p className="min-w-0 pt-2 leading-relaxed">{request.message}</p>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                        <Button type="button" variant="secondary" onClick={close} autoFocus={!request.onConfirm}>
                            {request.onConfirm ? t('app.cancel') : t('app.close')}
                        </Button>
                        {request.onConfirm && (
                            <Button
                                type="button"
                                variant={request.danger ? 'danger' : 'primary'}
                                onClick={() => {
                                    close();
                                    request.onConfirm?.();
                                }}
                            >
                                {request.confirmLabel ?? t('app.confirm')}
                            </Button>
                        )}
                    </div>
                </div>
            )}
        </dialog>
    );
}
