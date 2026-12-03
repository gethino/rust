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

/** The JSON shape of a Laravel for Rust `Paginator<T>`. */
export interface Paginator<T> {
    data: T[];
    current_page: number;
    last_page: number;
    total: number;
    prev_page_url: string | null;
    next_page_url: string | null;
}

export type CustomerKind = 'person' | 'company' | 'person_in_company';

export interface Customer {
    id: number;
    kind: CustomerKind;
    company_name: string | null;
    name: string;
    phone: string;
    email: string | null;
    address: string | null;
    archived_at: string | null;
}

export type ProductType = 'product' | 'service';

export type Scale = 'piece' | 'box' | 'kg' | 'ton' | 'meter' | 'm2' | 'm3' | 'liter' | 'hour' | 'day' | 'month';

export interface Product {
    id: number;
    name: string;
    category: string | null;
    product_type: ProductType;
    scale: Scale;
    /** Dirhams: 1.000 LYD = 1000. */
    default_price: number;
    is_active: boolean;
}
