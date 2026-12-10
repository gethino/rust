import { Printer, X } from 'lucide-react';
import { useEffect, useRef } from 'react';

import { Button } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

/**
 * The invoice in the company's own HTML layout, inside the app with Print and Close buttons, so people print it
 * instead of saving the HTML. The frame can't run scripts; it shares our origin only so Print can reach it.
 */
export function InvoiceViewer({
    url,
    onClose,
    autoPrint = false,
}: {
    url: string | null;
    onClose: () => void;
    /** Opens the browser's print dialog as soon as the page has loaded. */
    autoPrint?: boolean;
}) {
    const { t } = useLocale();
    const dialog = useRef<HTMLDialogElement>(null);
    const frame = useRef<HTMLIFrameElement>(null);

    useEffect(() => {
        if (url) {
            dialog.current?.showModal();
        } else {
            dialog.current?.close();
        }
    }, [url]);

    return (
        <dialog
            ref={dialog}
            onClose={onClose}
            className="m-auto h-[min(60rem,calc(100%-2rem))] w-[min(60rem,calc(100%-2rem))] overflow-hidden rounded-2xl border border-line bg-surface p-0 text-ink backdrop:bg-black/50"
        >
            {url && (
                <div className="grid h-full grid-rows-[auto_minmax(0,1fr)]">
                    <div className="flex items-center justify-end gap-2 border-b border-line p-3">
                        <Button type="button" icon={Printer} onClick={() => frame.current?.contentWindow?.print()}>
                            {t('app.print')}
                        </Button>
                        <Button type="button" variant="secondary" icon={X} onClick={onClose}>
                            {t('app.close')}
                        </Button>
                    </div>
                    <iframe
                        ref={frame}
                        src={url}
                        onLoad={() => autoPrint && frame.current?.contentWindow?.print()}
                        title={t('pdf.html')}
                        sandbox="allow-same-origin allow-modals"
                        className="size-full bg-canvas"
                    />
                </div>
            )}
        </dialog>
    );
}
