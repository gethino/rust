import { type CSSProperties, type RefObject, useLayoutEffect, useState } from 'react';

/**
 * Where a list that floats above the page goes: under `anchor`, or above it when the screen has no room below,
 * lined up with its start edge. Following scroll and resize while `open`.
 */
export function useFloating(anchor: RefObject<HTMLElement | null>, open: boolean, dir: string, minWidth = 160) {
    const [style, setStyle] = useState<CSSProperties>({});

    useLayoutEffect(() => {
        if (!open) {
            return;
        }
        const place = () => {
            const box = anchor.current?.getBoundingClientRect();
            if (!box) {
                return;
            }
            const below = window.innerHeight - box.bottom - 12;
            const above = box.top - 12;
            const flip = below < 320 && above > below;

            setStyle({
                position: 'fixed',
                minWidth: Math.max(box.width, minWidth),
                maxHeight: Math.min(360, flip ? above : below),
                ...(dir === 'rtl' ? { right: window.innerWidth - box.right } : { left: box.left }),
                ...(flip ? { bottom: window.innerHeight - box.top + 4 } : { top: box.bottom + 4 }),
            });
        };
        place();
        window.addEventListener('resize', place);
        window.addEventListener('scroll', place, true);

        return () => {
            window.removeEventListener('resize', place);
            window.removeEventListener('scroll', place, true);
        };
    }, [anchor, open, dir, minWidth]);

    return style;
}
