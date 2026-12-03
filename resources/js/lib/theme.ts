import { useState } from 'react';

/** Dark mode is a per-browser preference; app.html applies it before first paint. */
export function useTheme() {
    const [dark, setDark] = useState(
        () => typeof document !== 'undefined' && document.documentElement.classList.contains('dark'),
    );

    const toggle = () => {
        const next = !dark;
        document.documentElement.classList.toggle('dark', next);
        try {
            localStorage.setItem('theme', next ? 'dark' : 'light');
        } catch {
            // Private windows can refuse storage; the toggle still works for this page.
        }
        setDark(next);
    };

    return { dark, toggle };
}
