import { Badge, Money } from '@/components/ui';
import { useLocale } from '@/lib/i18n';

/** Over, short or balanced: the cashier's count against what the register should hold. */
export function Difference({ value }: { value: number }) {
    const { t } = useLocale();

    if (value === 0) {
        return <Badge tone="success">{t('registers.balanced')}</Badge>;
    }

    return (
        <Badge tone={value < 0 ? 'danger' : 'warning'}>
            {value < 0 ? t('registers.short') : t('registers.over')} · <Money value={Math.abs(value)} compact />
        </Badge>
    );
}
