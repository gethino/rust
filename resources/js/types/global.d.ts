import type { Locale, Permission } from '@/types';

declare module '@inertiajs/core' {
    export interface InertiaConfig {
        flashDataType: {
            status?: string;
            invitation_url?: string;
            /** Set the first time a member opens the dashboard, to start its tour. */
            first_visit?: boolean;
            account_username?: string;
            generated_password?: string;
            sale?: { id: number; number: string };
            customer?: { id: number };
            product?: { id: number };
        };
        sharedPageProps: {
            name: string;
            locale: Locale;
            auth: { id: number; name: string; email: string; isSuperAdmin: boolean } | null;
            tenant: { id: number; name: string; brand: string; logo: string | null } | null;
            tenants: { id: number; name: string }[];
            impersonating: boolean;
            permissions: Permission[];
        };
    }
}
