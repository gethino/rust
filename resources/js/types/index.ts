export type Locale = 'ar' | 'en';

/** A permission key such as `invoices.finalize`; the Rust `Permission` enum is the only list. */
export type Permission = string;

export interface Role {
    id: number;
    tenant_id: number;
    name: string;
    is_system: boolean;
    permissions: Permission[];
}
