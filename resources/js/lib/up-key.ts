import { router } from '@inertiajs/react';
import { useEffect } from 'react';

const interactive = 'input, textarea, select, button, a, [contenteditable=""], [contenteditable="true"], dialog[open]';

/** The up arrow goes back to the record's list page. It is a hidden shortcut, so nothing in the UI mentions it. */
export function useUpKey(listUrl: string) {
    useEffect(() => {
        const key = (event: KeyboardEvent) => {
            const typing = event.target instanceof Element && event.target.closest(interactive) !== null;
            if (event.key !== 'ArrowUp' || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || typing) {
                return;
            }
            event.preventDefault();
            router.visit(listUrl);
        };

        document.addEventListener('keydown', key);

        return () => document.removeEventListener('keydown', key);
    }, [listUrl]);
}
