import { Copy } from 'lucide-react';
import { useState } from 'react';

import { Button, Card, Ltr } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

export default function InvitationLink({ url }: { url: string }) {
    const { t } = useLocale();
    const [copied, setCopied] = useState(false);

    return (
        <Card title={t('companies.invitation')}>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <p className="min-w-0 text-sm break-all">
                    <Ltr>{url}</Ltr>
                </p>
                <Button
                    type="button"
                    variant="secondary"
                    icon={Copy}
                    onClick={() => void navigator.clipboard.writeText(url).then(() => setCopied(true))}
                >
                    {copied ? t('members.copied') : t('members.copy_link')}
                </Button>
            </div>
        </Card>
    );
}
