import type { Locale, Permission } from '@/types';

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        flashDataType: {
            status?: string;
        };
        sharedPageProps: {
            name: string;
            locale: Locale;
            auth: { id: number; name: string; email: string } | null;
            tenant: { id: number; name: string } | null;
            tenants: { id: number; name: string }[];
            permissions: Permission[];
        };
    }
}
