import { type CSSProperties, type RefObject, useLayoutEffect, useState } from 'react';

/**
 * Where a list that floats above the page goes: under `anchor`, or above it when the screen has no room below,
 * lined up with its start edge but kept inside the screen. `height` is what the list wants; it scrolls when the side
 * with the most room has less. Following scroll and resize while `open`.
 */
export function useFloating(
    anchor: RefObject<HTMLElement | null>,
    open: boolean,
    dir: string,
    minWidth = 160,
    height = 360,
) {
    const [style, setStyle] = useState<CSSProperties>({ position: 'fixed' });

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
            const flip = below < height && above > below;
            const width = Math.max(box.width, minWidth);
            const edge = 8;
            const clamp = (value: number) => Math.max(edge, Math.min(value, window.innerWidth - width - edge));

            setStyle({
                position: 'fixed',
                minWidth: width,
                maxHeight: Math.min(height, flip ? above : below),
                ...(dir === 'rtl' ? { right: clamp(window.innerWidth - box.right) } : { left: clamp(box.left) }),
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
    }, [anchor, open, dir, minWidth, height]);

    return style;
}
