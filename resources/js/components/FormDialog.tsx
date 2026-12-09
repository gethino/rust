import { X } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { PortalRoot } from '@/components/PortalRoot';
import { IconButton } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

/**
 * A small form in a dialog instead of a page of its own. `children` renders only while open, so every opening starts
 * from fresh field values, and receives `close` for the form's Cancel button and its `onSuccess`.
 */
export function FormDialog({
    open,
    onClose,
    title,
    children,
}: {
    open: boolean;
    onClose: () => void;
    title: string;
    children: (close: () => void) => ReactNode;
}) {
    const { t } = useLocale();
    const dialog = useRef<HTMLDialogElement>(null);
    const [root, setRoot] = useState<HTMLDialogElement | null>(null);

    useEffect(() => {
        const element = dialog.current;
        if (open && element && !element.open) {
            element.showModal();
        } else if (!open && element?.open) {
            element.close();
        }
    }, [open]);

    const close = () => dialog.current?.close();

    // Portaled to the body so it never nests inside another form on the page; React still bubbles a portal's submit
    // events to its parents, so they are stopped at the dialog.
    if (typeof document === 'undefined') {
        return null;
    }

    return createPortal(
        <dialog
            ref={(element) => {
                dialog.current = element;
                setRoot(element);
            }}
            onClose={onClose}
            onSubmit={(event) => event.stopPropagation()}
            onClick={(event) => event.target === dialog.current && close()}
            className="m-auto max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100%-2rem))] overflow-y-auto rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/40"
        >
            {open && (
                <PortalRoot.Provider value={root}>
                    <div className="grid gap-4 p-4 sm:p-5">
                        <header className="flex items-center justify-between gap-3">
                            <h2 className="text-lg font-semibold">{title}</h2>
                            <IconButton icon={X} label={t('app.close')} onClick={close} />
                        </header>
                        {children(close)}
                    </div>
                </PortalRoot.Provider>
            )}
        </dialog>,
        document.body,
    );
}
