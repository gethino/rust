import { createContext, useContext } from 'react';

/** Where floating lists render. A modal dialog makes the rest of the page inert, so lists inside one must render inside it. */
export const PortalRoot = createContext<HTMLElement | null>(null);

export const usePortalRoot = () => useContext(PortalRoot);
