import { Download, Share, X } from 'lucide-react';
import { useEffect, useState } from 'react';

import { Button } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

interface InstallEvent extends Event {
    prompt(): Promise<void>;
    userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const snoozeKey = 'install-snoozed-at';
const snoozeMs = 30 * 24 * 60 * 60 * 1000;

const installed = () =>
    matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;

const snoozed = () => {
    try {
        return Date.now() - Number(localStorage.getItem(snoozeKey)) < snoozeMs;
    } catch {
        return false;
    }
};

/** Safari on iPhone and iPad can add to the home screen but never fires an install event. */
const iosSafari = () => {
    const ua = navigator.userAgent;
    const ios = /iphone|ipad|ipod/i.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    return ios && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
};

/** A small, dismissible nudge to install the app. It sits in the page flow so it never covers a button, comes back at most monthly, and never shows inside the installed app. */
export default function InstallPrompt() {
    const { t } = useLocale();
    const [event, setEvent] = useState<InstallEvent | null>(null);
    const [ios, setIos] = useState(false);

    useEffect(() => {
        if (installed() || snoozed()) {
            return;
        }

        setIos(iosSafari());

        const onPrompt = (e: Event) => {
            e.preventDefault();
            setEvent(e as InstallEvent);
        };
        const onInstalled = () => {
            setEvent(null);
            setIos(false);
        };
        addEventListener('beforeinstallprompt', onPrompt);
        addEventListener('appinstalled', onInstalled);

        return () => {
            removeEventListener('beforeinstallprompt', onPrompt);
            removeEventListener('appinstalled', onInstalled);
        };
    }, []);

    if (!event && !ios) {
        return null;
    }

    const hide = () => {
        try {
            localStorage.setItem(snoozeKey, String(Date.now()));
        } catch {
            // Private windows can refuse storage; the prompt just comes back next visit.
        }
        setEvent(null);
        setIos(false);
    };

    const install = async () => {
        await event?.prompt();
        await event?.userChoice;
        hide();
    };

    return (
        <section
            aria-label={t('install.title')}
            className="grid gap-3 rounded-2xl border border-brand/40 bg-surface p-4"
        >
            <div className="flex items-start gap-3">
                <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand text-white">
                    <Download aria-hidden className="size-5" />
                </span>
                <div className="grid min-w-0 flex-1 gap-0.5">
                    <p className="font-semibold">{t('install.title')}</p>
                    <p className="text-sm text-muted">{t('install.body')}</p>
                    {!event && (
                        <p className="mt-1 flex items-center gap-1.5 text-sm font-medium">
                            <Share aria-hidden className="size-4 shrink-0 text-brand-text" />
                            {t('install.ios')}
                        </p>
                    )}
                </div>
                <button
                    type="button"
                    onClick={hide}
                    aria-label={t('install.later')}
                    className="-me-1 -mt-1 inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-canvas hover:text-ink"
                >
                    <X aria-hidden className="size-5" />
                </button>
            </div>
            {event && (
                <div className="flex gap-2">
                    <Button type="button" icon={Download} onClick={() => void install()}>
                        {t('install.action')}
                    </Button>
                    <Button type="button" variant="ghost" onClick={hide}>
                        {t('install.later')}
                    </Button>
                </div>
            )}
        </section>
    );
}
