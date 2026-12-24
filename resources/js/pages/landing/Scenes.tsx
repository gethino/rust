import {
    BadgeCheck,
    Check,
    Copy as CopyIcon,
    FileText,
    Image as ImageIcon,
    ImagePlus,
    Palette,
    Printer,
    ReceiptText,
    Search,
    Send,
    Sparkles,
    Upload,
    UserRound,
} from 'lucide-react';
import { useRef, useState } from 'react';

import { StatusBadge } from '@/components/InvoiceList';
import { MethodIcon } from '@/components/MethodPicker';
import { Button, Card, Input, Ltr, Money } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import type { Copy } from '@/pages/landing/copy';
import { Demo, PayVisual, PosVisual, RollingMoney, useVisibleInterval } from '@/pages/landing/Visuals';

// One small piece of the app for each ticked point of a showcase row, in the order of its points.

type Live = Copy['live'];
type Scene = (props: { text: Live }) => React.JSX.Element;

const number = (prefix: 'PRO' | 'INV', id: number) => `${prefix}-${String(id).padStart(4, '0')}`;

/** A counter that walks 0…steps-1 while the scene is on screen, starting over at the end. */
function useStep(steps: number, ms: number) {
    const [step, setStep] = useState(0);
    const ref = useVisibleInterval(() => setStep((current) => (current + 1) % steps), ms);

    return [step, setStep, ref] as const;
}

function NumberScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(4, 1300);
    const final = step >= 2;

    return (
        <Demo ref={ref}>
            <Card
                title={text.board.customers[3]}
                icon={FileText}
                actions={<StatusBadge status={final ? 'final' : 'proforma'} />}
            >
                <div className="grid justify-items-center gap-5 py-4 text-center">
                    <p key={String(final)} className="lp-pop text-4xl font-extrabold text-brand-text sm:text-5xl">
                        <Ltr>{number(final ? 'INV' : 'PRO', 13)}</Ltr>
                    </p>
                    <p className="text-2xl font-bold">
                        <Money value={620_000} compact />
                    </p>
                    <Button
                        type="button"
                        icon={final ? Check : BadgeCheck}
                        onClick={() => setStep(final ? 0 : 2)}
                        className="w-full"
                    >
                        {final ? t('invoices.status.final') : t('invoices.finalize')}
                    </Button>
                </div>
            </Card>
        </Demo>
    );
}

const listed = [
    { id: 12, customer: 0, total: 1_990_000, status: 'final' },
    { id: 11, customer: 2, total: 485_000, status: 'paid' },
    { id: 10, customer: 1, total: 620_000, status: 'final' },
    { id: 9, customer: 0, total: 720_000, status: 'paid' },
] as const;

function SearchScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const { customers } = text.board;
    const [search, setSearch] = useState('');
    const [typing, setTyping] = useState(false);
    const step = useRef(0);
    const wanted = customers[0];
    const rows = listed.filter((row) => customers[row.customer].toLowerCase().includes(search.trim().toLowerCase()));

    const ref = useVisibleInterval(() => {
        if (typing) {
            return;
        }

        // Rest, type the name a letter at a time, rest on the results, start over.
        const at = step.current++ % (wanted.length + 18);
        setSearch(at < 5 ? '' : wanted.slice(0, at - 4));
    }, 200);

    return (
        <Demo ref={ref}>
            <Card title={t('invoices.title')} icon={ReceiptText}>
                <label className="relative block">
                    <span className="sr-only">{t('invoices.search')}</span>
                    <Search
                        aria-hidden
                        className="pointer-events-none absolute start-3.5 top-1/2 size-5 -translate-y-1/2 text-muted"
                    />
                    <Input
                        value={search}
                        placeholder={t('invoices.search')}
                        onFocus={() => setTyping(true)}
                        onBlur={() => setTyping(false)}
                        onChange={(event) => setSearch(event.target.value)}
                        className="ps-11"
                    />
                </label>
                <ul className="mt-2 h-[19rem] divide-y divide-line overflow-hidden">
                    {rows.map((row) => (
                        <li key={row.id} className="lp-pop flex h-19 items-center justify-between gap-3">
                            <div className="grid min-w-0 gap-1">
                                <p className="truncate font-semibold">{customers[row.customer]}</p>
                                <p className="flex items-center gap-2 text-sm text-muted">
                                    <Ltr>{number('INV', row.id)}</Ltr>
                                    <StatusBadge status={row.status} />
                                </p>
                            </div>
                            <p className="text-lg font-bold whitespace-nowrap">
                                <Money value={row.total} compact />
                            </p>
                        </li>
                    ))}
                </ul>
            </Card>
        </Demo>
    );
}

const owed = [
    { id: 12, amount: 790_000 },
    { id: 7, amount: 2_037_500 },
    { id: 5, amount: 360_000 },
];

function OwesScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, , ref] = useStep(owed.length + 3, 900);
    const shown = owed.slice(0, step);

    return (
        <Demo ref={ref}>
            <Card title={text.board.customers[0]} icon={UserRound}>
                <div className="rounded-2xl bg-warning-soft px-4 py-5 text-center text-warning-text">
                    <p className="font-semibold">{t('customers.balance')}</p>
                    <p className="mt-1 text-4xl font-extrabold">
                        <RollingMoney
                            value={shown.reduce((sum, invoice) => sum + invoice.amount, 0)}
                            currencyClassName="text-lg"
                        />
                    </p>
                </div>
                <ul className="mt-2 h-40 divide-y divide-line">
                    {shown.map((invoice) => (
                        <li key={invoice.id} className="lp-pop flex h-13 items-center justify-between gap-3">
                            <span className="font-semibold text-brand-text">
                                <Ltr>{number('INV', invoice.id)}</Ltr>
                            </span>
                            <span className="font-semibold">
                                <Money value={invoice.amount} compact />
                            </span>
                        </li>
                    ))}
                </ul>
            </Card>
        </Demo>
    );
}

const methods = ['cash', 'card', 'bank_transfer', 'cheque'] as const;

function MethodScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(methods.length + 1, 1400);
    const method = methods[step % methods.length];

    return (
        <Demo ref={ref}>
            <Card title={text.pos.walkIn} icon={UserRound}>
                <p className="py-2 text-center text-4xl font-extrabold">
                    <Money value={254_500} compact currencyClassName="text-lg" />
                </p>
                <p className="mt-3 mb-2 text-sm font-medium">{t('payments.method')}</p>
                <div className="grid grid-cols-2 gap-2">
                    {methods.map((candidate, index) => (
                        <button
                            key={candidate}
                            type="button"
                            aria-pressed={method === candidate}
                            onClick={() => setStep(index)}
                            className={`flex min-h-14 items-center justify-center gap-2 rounded-xl border px-2 font-semibold transition-colors ${method === candidate ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-canvas text-muted'}`}
                        >
                            <MethodIcon method={candidate} />
                            {t(`payments.method.${candidate}`)}
                        </button>
                    ))}
                </div>
                <Button type="button" icon={Check} className="mt-4 w-full">
                    {t('pos.charge')}
                </Button>
            </Card>
        </Demo>
    );
}

function PrintScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(4, 1400);
    const printed = step > 0;
    const lines = text.pos.products.slice(0, 3);

    return (
        <Demo ref={ref}>
            <Card title={t('pos.sold', { number: number('INV', 47) })} icon={Check}>
                <div className="h-56 overflow-hidden rounded-xl bg-canvas px-6 pt-3">
                    {printed && (
                        <div className="lp-print mx-auto max-w-60 bg-surface p-4 text-sm shadow-md">
                            <p className="text-center font-bold">
                                <Ltr>{number('INV', 47)}</Ltr>
                            </p>
                            <ul className="mt-2 border-y border-dashed border-line py-2">
                                {lines.map((line) => (
                                    <li key={line.name} className="flex justify-between gap-2 py-0.5">
                                        <span className="truncate">{line.name}</span>
                                        <span className="whitespace-nowrap">
                                            <Money value={line.price} compact />
                                        </span>
                                    </li>
                                ))}
                            </ul>
                            <p className="mt-2 flex justify-between font-bold">
                                <span>{t('invoices.total')}</span>
                                <span>
                                    <Money value={lines.reduce((sum, line) => sum + line.price, 0)} compact />
                                </span>
                            </p>
                        </div>
                    )}
                </div>
                <Button type="button" icon={Printer} onClick={() => setStep(1)} className="mt-4 w-full">
                    {t('pos.print')}
                </Button>
            </Card>
        </Demo>
    );
}

function StatusScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, , ref] = useStep(5, 1200);
    const paid = [0, 400_000, 900_000, 1_200_000, 1_200_000][step];
    const done = paid === 1_200_000;

    return (
        <Demo ref={ref}>
            <Card title={text.pay.customer} icon={ReceiptText}>
                <div className="grid justify-items-center gap-5 py-6">
                    <span key={String(done)} className="lp-bump origin-center scale-150">
                        <StatusBadge status={done ? 'paid' : 'final'} />
                    </span>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-canvas">
                        <div
                            className="h-full rounded-full bg-brand transition-[width] duration-700"
                            style={{ width: `${(paid / 1_200_000) * 100}%` }}
                        />
                    </div>
                    <dl className="grid w-full grid-cols-2 text-center">
                        <div>
                            <dt className="text-sm text-muted">{t('invoices.paid')}</dt>
                            <dd className="text-2xl font-bold">
                                <RollingMoney value={paid} currencyClassName="text-sm" />
                            </dd>
                        </div>
                        <div>
                            <dt className="text-sm text-muted">{t('invoices.balance')}</dt>
                            <dd className="text-2xl font-bold">
                                <RollingMoney value={1_200_000 - paid} currencyClassName="text-sm" />
                            </dd>
                        </div>
                    </dl>
                </div>
            </Card>
        </Demo>
    );
}

function ShareScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(5, 1200);
    const sent = step > 1;

    return (
        <Demo ref={ref}>
            <Card title={text.pay.customer} icon={ReceiptText} actions={<StatusBadge status="final" />}>
                <p className="text-center text-3xl font-extrabold">
                    <Money value={1_200_000} compact currencyClassName="text-base" />
                </p>
                <Button type="button" icon={Send} onClick={() => setStep(2)} className="mt-4 w-full">
                    {t('pdf.share')}
                </Button>
                <div className="mt-4 h-32 rounded-2xl bg-canvas p-3">
                    {sent && (
                        <div className="lp-pop ms-auto w-fit max-w-[85%] rounded-2xl bg-brand-soft p-3 text-sm">
                            <p className="flex items-center gap-2 font-bold text-brand-text">
                                <FileText aria-hidden className="size-4" />
                                <Ltr>{text.pay.invoice}.pdf</Ltr>
                            </p>
                            <p className="mt-1">{text.pay.message}</p>
                        </div>
                    )}
                </div>
            </Card>
        </Demo>
    );
}

type Layout = 'minimal' | 'classic' | 'receipt' | 'custom';

/** A printed invoice in miniature, laid out the way each template does it. */
function Paper({ text, layout, logo }: { text: Live; layout: Layout; logo: boolean }) {
    const { t } = useLocale();
    const lines = text.pos.products.slice(0, 3);
    const total = lines.reduce((sum, line) => sum + line.price, 0);
    const mark = logo && (
        <span
            className={`lp-pop inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-dashed px-2.5 py-2 text-xs font-semibold ${layout === 'classic' || layout === 'custom' ? 'border-white/70 text-white' : 'border-brand text-brand-text'}`}
        >
            <ImageIcon aria-hidden className="size-4" />
            {text.design.logo}
        </span>
    );
    const header = {
        minimal: 'border-t-4 border-brand pt-3',
        classic: '-mx-4 -mt-4 bg-brand-strong px-4 py-3 text-white',
        receipt: 'flex-col border-b border-dashed border-line pb-2 text-center',
        custom: '-mx-4 -mt-4 flex-row-reverse rounded-b-3xl bg-linear-to-br from-info-text to-danger-text px-4 py-4 text-white',
    }[layout];

    return (
        <div
            key={layout}
            className={`lp-pop mx-auto grid h-64 content-start gap-3 overflow-hidden bg-surface p-4 text-sm shadow-md ring-1 ring-line ${layout === 'receipt' ? 'max-w-48' : 'max-w-xs'}`}
        >
            <div className={`flex items-center justify-between gap-3 ${header}`}>
                <div className="min-w-0">
                    <p className="truncate font-bold">{text.design.company}</p>
                    <p className="text-xs opacity-70">
                        <Ltr>{number('INV', 47)}</Ltr>
                    </p>
                </div>
                {mark}
            </div>
            <ul className={layout === 'classic' ? 'divide-y divide-line border border-line' : ''}>
                {lines.map((line) => (
                    <li
                        key={line.name}
                        className={`flex justify-between gap-2 py-1 ${layout === 'classic' ? 'px-2' : ''}`}
                    >
                        <span className="truncate">{line.name}</span>
                        <span className="whitespace-nowrap">
                            <Money value={line.price} compact />
                        </span>
                    </li>
                ))}
            </ul>
            <p
                className={`flex justify-between gap-2 font-bold ${layout === 'custom' ? 'rounded-full bg-info-soft px-3 py-1.5 text-info-text' : 'border-t border-line pt-2'}`}
            >
                <span>{t('invoices.total')}</span>
                <span className="whitespace-nowrap">
                    <Money value={total} compact />
                </span>
            </p>
        </div>
    );
}

function LogoScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(4, 1200);
    const logo = step > 0;

    return (
        <Demo ref={ref}>
            <Card title={t('company.logo')} icon={ImagePlus}>
                <div className="rounded-xl bg-canvas p-4">
                    <Paper text={text} layout="minimal" logo={logo} />
                </div>
                <Button type="button" icon={logo ? Check : Upload} onClick={() => setStep(1)} className="mt-4 w-full">
                    {t('company.logo_upload')}
                </Button>
            </Card>
        </Demo>
    );
}

const templates = ['minimal', 'classic', 'receipt'] as const;

function TemplateScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(templates.length, 2000);

    return (
        <Demo ref={ref}>
            <Card title={t('company.template')} icon={Palette}>
                <div className="rounded-xl bg-canvas p-4">
                    <Paper text={text} layout={templates[step]} logo />
                </div>
                <div className="mt-4 grid grid-cols-3 gap-2">
                    {templates.map((template, index) => (
                        <button
                            key={template}
                            type="button"
                            aria-pressed={step === index}
                            onClick={() => setStep(index)}
                            className={`min-h-14 rounded-xl border px-1 text-sm font-semibold transition-colors ${step === index ? 'border-brand bg-brand-soft text-brand-text' : 'border-line bg-canvas text-muted'}`}
                        >
                            {t(`pdf.template.${template}`)}
                        </button>
                    ))}
                </div>
            </Card>
        </Demo>
    );
}

function OwnDesignScene({ text }: { text: Live }) {
    const { t } = useLocale();
    const [step, setStep, ref] = useStep(6, 1300);
    const uploaded = step >= 3;

    return (
        <Demo ref={ref}>
            <Card title={t('pdf.html')} icon={Sparkles}>
                <div className="rounded-xl bg-canvas p-4">
                    <Paper text={text} layout={uploaded ? 'custom' : 'minimal'} logo />
                </div>
                <div className="mt-4 grid gap-2">
                    <Button
                        type="button"
                        variant="secondary"
                        icon={step >= 1 ? Check : CopyIcon}
                        onClick={() => setStep(1)}
                    >
                        {t('company.html_template_copy')}
                    </Button>
                    <Button type="button" icon={uploaded ? Check : Upload} onClick={() => setStep(3)}>
                        {t('company.html_template_upload')}
                    </Button>
                </div>
            </Card>
        </Demo>
    );
}

export const scenes: Record<Copy['showcase'][number]['demo'], Scene[]> = {
    invoices: [NumberScene, SearchScene, OwesScene],
    pos: [PosVisual, MethodScene, PrintScene],
    payments: [PayVisual, StatusScene, ShareScene],
    design: [LogoScene, TemplateScene, OwnDesignScene],
};
