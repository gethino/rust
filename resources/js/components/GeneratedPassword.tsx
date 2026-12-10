import { Copy } from 'lucide-react';
import { useState } from 'react';

import { Button, Card, Ltr } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

/** A generated password is shown once, right after the account is created. */
export default function GeneratedPassword({ username, password }: { username?: string; password: string }) {
    const { t } = useLocale();
    const [copied, setCopied] = useState(false);

    return (
        <Card title={t('companies.generated_password')}>
            <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="grid min-w-0 gap-1 text-sm break-all">
                    {username && (
                        <p>
                            <Ltr>{username}</Ltr>
                        </p>
                    )}
                    <p className="font-mono font-semibold">
                        <Ltr>{password}</Ltr>
                    </p>
                    <p className="text-muted">{t('companies.generated_password_hint')}</p>
                </div>
                <Button
                    type="button"
                    variant="secondary"
                    icon={Copy}
                    onClick={() => void navigator.clipboard.writeText(password).then(() => setCopied(true))}
                >
                    {copied ? t('members.copied') : t('companies.copy_password')}
                </Button>
            </div>
        </Card>
    );
}
