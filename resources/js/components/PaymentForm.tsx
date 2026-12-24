import { Form } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { useState } from 'react';

import { MethodPicker } from '@/components/MethodPicker';
import { Button, Field, Input, Money, MoneyInput } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { decimalInput, moneyInput, parseMilli } from '@/lib/money';
import type { PaymentMethod } from '@/types';

/** Records a payment against an invoice; the amount starts at the balance still owed. */
export function PaymentForm({
    invoice,
    methods,
    today,
    onSuccess,
}: {
    invoice: { id: number; balance: number };
    methods: PaymentMethod[];
    /** Libya date: default and `max` of the date input. */
    today: string;
    onSuccess?: () => void;
}) {
    const { t } = useLocale();
    const [amount, setAmount] = useState(moneyInput(invoice.balance, true));
    const collecting = parseMilli(amount) ?? 0;

    return (
        // Remount after each payment so the amount starts from the new balance.
        <Form
            key={invoice.balance}
            action={`/invoices/${invoice.id}/payments`}
            method="post"
            transform={(data) => ({ ...data, amount: decimalInput(String(data.amount ?? '')) })}
            options={{ preserveScroll: true }}
            onSuccess={onSuccess}
            noValidate
            className="grid gap-4"
        >
            {({ errors, processing }) => (
                <>
                    <Field
                        label={`${t('payments.amount')} (${t('app.currency')})`}
                        error={errors.amount}
                        tour="payment.amount"
                    >
                        <MoneyInput
                            name="amount"
                            defaultValue={moneyInput(invoice.balance, true)}
                            onFocus={(event) => event.target.select()}
                            onChange={(event) => setAmount(event.target.value)}
                            className="min-h-12 text-lg font-semibold tabular-nums"
                            required
                            autoFocus={Boolean(onSuccess)}
                        />
                    </Field>
                    <Field label={t('payments.date')} error={errors.paid_at} tour="payment.date">
                        <Input name="paid_at" type="date" dir="ltr" max={today} defaultValue={today} required />
                    </Field>
                    <div data-tour="payment.method">
                        <MethodPicker methods={methods} error={errors.method} />
                    </div>
                    <Field label={t('payments.reference')} error={errors.reference}>
                        <Input name="reference" maxLength={100} />
                    </Field>
                    <Button icon={Check} disabled={processing} data-tour="payment.save">
                        <span>
                            {t('payments.record')}
                            {collecting > 0 && (
                                <>
                                    {' · '}
                                    <Money value={collecting} compact />
                                </>
                            )}
                        </span>
                    </Button>
                </>
            )}
        </Form>
    );
}
