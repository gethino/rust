import { ListChecks } from 'lucide-react';

import { td, th } from '@/components/ListView';
import { Badge, Card, EmptyState, Ltr, WhatsApp } from '@/components/ui';
import AppLayout from '@/layouts/AppLayout';

interface Entry {
    id: number;
    name: string;
    phone: string;
    business: string | null;
    locale: 'ar' | 'en';
    created_at: string;
}

export default function Waitlist({ entries }: { entries: Entry[] }) {
    return (
        <AppLayout title="Waitlist" subtitle={`${entries.length} people asked to hear when the app opens.`}>
            <Card flush tour="platform.waitlist">
                {entries.length === 0 ? (
                    <EmptyState icon={ListChecks}>Nobody has joined yet.</EmptyState>
                ) : (
                    <table className="w-full text-sm">
                        <thead>
                            <tr>
                                <th className={th}>Name</th>
                                <th className={th}>Business</th>
                                <th className={th}>Phone</th>
                                <th className={th}>Language</th>
                                <th className={th}>Joined</th>
                            </tr>
                        </thead>
                        <tbody>
                            {entries.map((entry) => (
                                <tr key={entry.id}>
                                    <td className={`${td} font-semibold`}>{entry.name}</td>
                                    <td className={td}>{entry.business ?? '—'}</td>
                                    <td className={td}>
                                        <WhatsApp phone={entry.phone} />
                                    </td>
                                    <td className={td}>
                                        <Badge>{entry.locale === 'ar' ? 'Arabic' : 'English'}</Badge>
                                    </td>
                                    <td className={`${td} whitespace-nowrap text-muted`}>
                                        <Ltr>{entry.created_at.slice(0, 10)}</Ltr>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </Card>
        </AppLayout>
    );
}
