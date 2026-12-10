import { ReceiptText } from 'lucide-react';

/** The product's logo tile, shared by the public site and the guest (login) pages. */
export default function BrandMark() {
    return (
        <span className="inline-flex size-10 items-center justify-center rounded-xl bg-brand text-white shadow-sm">
            <ReceiptText aria-hidden className="size-5" />
        </span>
    );
}
