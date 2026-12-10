import { router, usePage } from '@inertiajs/react';
import { type CSSProperties, useEffect } from 'react';
import { Toaster, toast } from 'sonner';

import { type TranslationKey, useLocale } from '@/lib/i18n';
import { useTheme } from '@/lib/theme';

/** Flash messages that report something that did not work rather than something that did. */
const failures = new Set<string>();

// Our colour tokens flip with the theme, so the toasts follow dark mode without a second palette.
const colors = {
    '--normal-bg': 'var(--surface)',
    '--normal-text': 'var(--ink)',
    '--normal-border': 'var(--line)',
    '--success-bg': 'var(--brand-soft)',
    '--success-text': 'var(--brand-text)',
    '--success-border': 'var(--brand)',
    '--error-bg': 'var(--danger-soft)',
    '--error-text': 'var(--danger-text)',
    '--error-border': 'var(--danger)',
    fontFamily: 'inherit',
} as CSSProperties;

/** Shows the page's flash message, rejected forms and lost connections as toasts, in the page's language and direction. */
export default function Toasts() {
    const { flash } = usePage();
    const { dir, t } = useLocale();
    const { dark } = useTheme();
    const status = typeof flash.status === 'string' ? flash.status : null;

    useEffect(() => {
        if (status) {
            const show = failures.has(status) ? toast.error : toast.success;
            show(t(`flash.${status}` as TranslationKey), {
                id: `flash-${status}`,
                duration: 5000,
            });
        }
        // `t` changes with the language only, and a language switch is a new page anyway.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [flash]);

    useEffect(() => {
        const offInvalid = router.on('error', () =>
            toast.error(t('error.fix_fields'), { id: 'fix-fields', duration: 5000 }),
        );
        const offFailed = router.on('networkError', () => {
            toast.error(t('error.network'), { id: 'network-error', duration: 5000 });
        });

        // A toast belongs to the page that raised it; leaving the page closes it.
        const offStart = router.on('start', () => toast.dismiss());

        return () => {
            offStart();
            offInvalid();
            offFailed();
        };
    }, [t]);

    return (
        <Toaster
            dir={dir}
            theme={dark ? 'dark' : 'light'}
            position="top-center"
            richColors
            closeButton
            duration={5000}
            containerAriaLabel={t('toast.region')}
            style={colors}
            toastOptions={{
                classNames: { error: 'font-medium', success: 'font-medium' },
            }}
        />
    );
}
