import { Form, Head, Link, router, usePage } from '@inertiajs/react';
import {
    ArrowLeft,
    ArrowRight,
    Banknote,
    BarChart3,
    Check,
    CircleCheck,
    FileText,
    Languages,
    LogIn,
    MessageCircle,
    Printer,
    ShoppingCart,
    Smartphone,
    SquareKanban,
    Users,
    UsersRound,
    CloudDownload,
    MousePointerClick,
} from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';

import { useDocumentDirection } from '@/layouts/AppLayout';
import BrandMark from '@/components/BrandMark';
import { Button, Field, Input, NameInput, PhoneInput } from '@/components/ui';
import { useLocale } from '@/lib/i18n';
import { PhoneVisual } from '@/pages/landing/Phone';
import { CountUp, HeroBoard, ProjectVisual } from '@/pages/landing/Visuals';
import { scenes } from '@/pages/landing/Scenes';
import { brand, type Copy, copy, type FeatureIcon } from '@/pages/landing/copy';
import type { Locale } from '@/types';

const featureIcons: Record<FeatureIcon, typeof FileText> = {
    invoice: FileText,
    payments: Banknote,
    cashier: ShoppingCart,
    board: SquareKanban,
    people: Users,
    reports: BarChart3,
    print: Printer,
    team: UsersRound,
    phone: Smartphone,
    language: Languages,
};

const section = 'mx-auto w-full max-w-6xl px-5 sm:px-8';
const heading = 'text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl';

export default function Landing() {
    const { locale, t } = useLocale();
    const text = copy[locale];

    useLightPage();
    useDocumentDirection();

    return (
        <>
            <Head title={text.meta.title}>
                <meta name="description" content={text.meta.description} />
            </Head>

            <Header text={text} locale={locale} loginLabel={t('auth.login')} />
            <main>
                <Hero text={text} locale={locale} />
                <Stats text={text} />
                <Pains text={text} />
                <Showcase text={text} />
                <Features text={text} />
                <Projects text={text} />
                <MobileBand text={text} />
                <Steps text={text} />
                <Pricing text={text} />
                <Stories text={text} />
                <Faq text={text} />
                <Join text={text} />
            </main>
            <Footer text={text} locale={locale} loginLabel={t('auth.login')} />
        </>
    );
}

/** The public site is always light, whatever the app's theme is set to. */
function useLightPage() {
    useEffect(() => {
        const root = document.documentElement;
        const wasDark = root.classList.contains('dark');
        root.classList.remove('dark');
        root.style.scrollBehavior = 'smooth';

        return () => {
            root.style.scrollBehavior = '';
            if (wasDark) {
                root.classList.add('dark');
            }
        };
    }, []);
}

function Header({ text, locale, loginLabel }: { text: Copy; locale: Locale; loginLabel: string }) {
    const links = [
        ['#features', text.nav.features],
        ['#pricing', text.nav.pricing],
        ['#stories', text.nav.stories],
        ['#faq', text.nav.faq],
    ];

    return (
        <header className="sticky top-0 z-30 border-b border-line/70 bg-surface/85 backdrop-blur">
            <div className={`${section} flex h-16 items-center justify-between gap-3`}>
                <a href="#top" className="flex items-center gap-2.5 text-lg font-extrabold">
                    <BrandMark />
                    {brand[locale]}
                </a>

                <nav className="hidden items-center gap-1 lg:flex">
                    {links.map(([href, label]) => (
                        <a
                            key={href}
                            href={href}
                            className="rounded-lg px-3.5 py-2 text-[15px] font-medium text-muted hover:bg-canvas hover:text-ink"
                        >
                            {label}
                        </a>
                    ))}
                </nav>

                <div className="flex items-center gap-1 sm:gap-2">
                    <LanguageButton locale={locale} />
                    <Link
                        href="/login"
                        className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-[15px] font-semibold text-ink hover:bg-canvas"
                    >
                        <LogIn aria-hidden className="size-4" />
                        <span className="max-sm:sr-only">{loginLabel}</span>
                    </Link>
                    <a
                        href="#join"
                        className="inline-flex min-h-11 items-center rounded-[10px] bg-brand px-4 text-[15px] font-bold text-white shadow-sm hover:bg-brand-strong"
                    >
                        <span className="sm:hidden">{locale === 'ar' ? 'انضم' : 'Join'}</span>
                        <span className="max-sm:hidden">{text.nav.join}</span>
                    </a>
                </div>
            </div>
        </header>
    );
}

function LanguageButton({ locale }: { locale: Locale }) {
    return (
        <button
            type="button"
            onClick={() => router.put('/locale', { locale: locale === 'ar' ? 'en' : 'ar' }, { preserveScroll: true })}
            className="inline-flex min-h-11 items-center gap-2 rounded-[10px] px-3 text-[15px] font-medium text-muted hover:bg-canvas hover:text-ink"
        >
            <Languages aria-hidden className="size-4" />
            {locale === 'ar' ? 'English' : 'العربية'}
        </button>
    );
}

function Hero({ text, locale }: { text: Copy; locale: Locale }) {
    const Arrow = locale === 'ar' ? ArrowLeft : ArrowRight;

    return (
        <section id="top" className="relative overflow-hidden bg-linear-to-b from-brand-soft via-canvas to-canvas">
            <div className={`${section} grid gap-12 pt-12 pb-10 sm:pt-16 lg:pt-20`}>
                <div className="mx-auto grid max-w-3xl justify-items-center gap-6 text-center">
                    <span className="rounded-full border border-brand/25 bg-surface px-4 py-1.5 text-sm font-semibold text-brand-text shadow-sm">
                        {text.hero.kicker}
                    </span>
                    <h1 className="text-5xl leading-[1.15] font-extrabold tracking-tight sm:text-6xl lg:text-7xl">
                        {text.hero.title}
                        <span className="block text-brand-text">{text.hero.highlight}</span>
                    </h1>
                    <p className="max-w-2xl text-lg leading-relaxed text-muted sm:text-xl">{text.hero.subtitle}</p>
                    <div className="flex flex-wrap justify-center gap-3">
                        <a
                            href="#join"
                            className="inline-flex min-h-14 items-center gap-2 rounded-xl bg-brand px-7 text-lg font-bold text-white shadow-lg shadow-brand/25 hover:bg-brand-strong"
                        >
                            {text.hero.cta}
                            <Arrow aria-hidden className="size-5" />
                        </a>
                        <a
                            href="#features"
                            className="inline-flex min-h-14 items-center rounded-xl border border-line bg-surface px-7 text-lg font-semibold hover:bg-canvas"
                        >
                            {text.hero.secondary}
                        </a>
                    </div>
                    <ul className="flex flex-wrap justify-center gap-x-6 gap-y-2 text-[15px] font-medium text-muted">
                        {text.hero.points.map((point) => (
                            <li key={point} className="flex items-center gap-1.5">
                                <CircleCheck aria-hidden className="size-4.5 text-brand" />
                                {point}
                            </li>
                        ))}
                    </ul>
                </div>

                <div className="mx-auto w-full max-w-3xl">
                    <HeroBoard text={text.live} />
                </div>
            </div>
        </section>
    );
}

function Stats({ text }: { text: Copy }) {
    return (
        <section className={`${section} py-10`}>
            <dl className="grid grid-cols-2 gap-4 rounded-3xl border border-line bg-surface p-6 shadow-sm sm:p-8 lg:grid-cols-4">
                {text.stats.map((stat) => (
                    <div key={stat.label} className="grid gap-1 text-center">
                        <dt className="order-2 text-sm text-muted sm:text-base">{stat.label}</dt>
                        <dd className="text-3xl font-extrabold text-brand-text sm:text-4xl">
                            <CountUp value={stat.value} suffix={stat.suffix} />
                        </dd>
                    </div>
                ))}
            </dl>
        </section>
    );
}

function Pains({ text }: { text: Copy }) {
    return (
        <section className={`${section} py-16 sm:py-24`}>
            <h2 className={`${heading} mx-auto max-w-3xl text-center`}>{text.pains.title}</h2>
            <div className="mt-10 grid gap-4 md:grid-cols-3">
                {text.pains.items.map((item, index) => (
                    <div key={item.title} className="rounded-3xl border border-line bg-surface p-7">
                        <span className="inline-flex size-11 items-center justify-center rounded-2xl bg-warning-soft text-xl font-extrabold text-warning-text">
                            {index + 1}
                        </span>
                        <h3 className="mt-4 text-xl font-bold">{item.title}</h3>
                        <p className="mt-2 leading-relaxed text-muted">{item.text}</p>
                    </div>
                ))}
            </div>
        </section>
    );
}

function Showcase({ text }: { text: Copy }) {
    return (
        <section className="bg-surface py-16 sm:py-24">
            <div className={`${section} grid gap-20 sm:gap-28`}>
                {text.showcase.map((item, index) => (
                    <ShowcaseRow key={item.demo} item={item} live={text.live} flipped={index % 2 === 1} />
                ))}
            </div>
        </section>
    );
}

/** The ticked points are tabs, each with its own demo; they take turns until the visitor is using one. */
function ShowcaseRow({
    item,
    live,
    flipped,
}: {
    item: Copy['showcase'][number];
    live: Copy['live'];
    flipped: boolean;
}) {
    const [active, setActive] = useState(0);
    const [visible, setVisible] = useState(false);
    const [held, setHeld] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const Scene = scenes[item.demo][active];

    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting), { threshold: 0.2 });

        observer.observe(ref.current!);

        return () => observer.disconnect();
    }, []);

    return (
        <div
            ref={ref}
            className={`grid items-center gap-8 lg:grid-cols-2 lg:gap-14 ${flipped ? 'lg:[&>*:first-child]:order-2' : ''}`}
        >
            <Pitch item={item}>
                <ul className="grid gap-2">
                    {item.points.map((point, index) => (
                        <li key={point}>
                            <button
                                type="button"
                                aria-pressed={index === active}
                                onClick={() => setActive(index)}
                                className={`relative flex min-h-13 w-full items-center gap-3 overflow-hidden rounded-2xl border px-4 py-2.5 text-start text-[17px] font-medium transition-colors ${index === active ? 'border-brand bg-brand-soft/60' : 'border-line hover:bg-canvas'}`}
                            >
                                <span
                                    className={`inline-flex size-6 shrink-0 items-center justify-center rounded-full ${index === active ? 'bg-brand text-white' : 'bg-brand-soft text-brand-text'}`}
                                >
                                    <Check aria-hidden className="size-4" />
                                </span>
                                {point}
                                {index === active && (
                                    <span
                                        aria-hidden
                                        onAnimationEnd={() => setActive((active + 1) % item.points.length)}
                                        className="lp-progress absolute start-0 bottom-0 h-1 bg-brand"
                                        style={{ animationPlayState: visible && !held ? 'running' : 'paused' }}
                                    />
                                )}
                            </button>
                        </li>
                    ))}
                </ul>
            </Pitch>
            <div
                className="grid min-h-[37rem] min-w-0 content-center"
                onPointerEnter={(event) => event.pointerType === 'mouse' && setHeld(true)}
                onPointerLeave={() => setHeld(false)}
                onFocus={() => setHeld(true)}
                onBlur={() => setHeld(false)}
            >
                <div key={active} className="lp-pop">
                    <Scene text={live} />
                </div>
            </div>
        </div>
    );
}

/** A feature's label, title, text and ticked points, beside its picture. */
function Pitch({
    item,
    children,
}: {
    item: { label: string; title: string; text: string; points: string[] };
    /** Replaces the plain list of points. */
    children?: ReactNode;
}) {
    return (
        <div className="grid gap-5">
            <span className="w-fit rounded-full bg-brand-soft px-3.5 py-1 text-sm font-bold text-brand-text">
                {item.label}
            </span>
            <h2 className="text-3xl leading-tight font-extrabold sm:text-4xl">{item.title}</h2>
            <p className="text-lg leading-relaxed text-muted">{item.text}</p>
            {children ?? (
                <ul className="grid gap-3">
                    {item.points.map((point) => (
                        <li key={point} className="flex items-start gap-3 text-[17px] font-medium">
                            <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-brand text-white">
                                <Check aria-hidden className="size-4" />
                            </span>
                            {point}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function Projects({ text }: { text: Copy }) {
    return (
        <section id="projects" className="scroll-mt-16 bg-surface py-16 sm:py-24">
            <div className={`${section} grid items-center gap-10 lg:grid-cols-2 lg:gap-14`}>
                <Pitch item={text.projects} />
                <ProjectVisual text={text.projects} />
            </div>
        </section>
    );
}

function Features({ text }: { text: Copy }) {
    return (
        <section id="features" className={`${section} scroll-mt-20 py-16 sm:py-24`}>
            <div className="mx-auto max-w-3xl text-center">
                <h2 className={heading}>{text.features.title}</h2>
                <p className="mt-4 text-lg text-muted">{text.features.subtitle}</p>
            </div>
            <div className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {text.features.items.map((item) => {
                    const Icon = featureIcons[item.icon];

                    return (
                        <div
                            key={item.title}
                            className="rounded-3xl border border-line bg-surface p-7 transition-shadow hover:shadow-lg"
                        >
                            <span className="inline-flex size-12 items-center justify-center rounded-2xl bg-brand-soft text-brand-text">
                                <Icon aria-hidden className="size-6" />
                            </span>
                            <h3 className="mt-5 text-xl font-bold">{item.title}</h3>
                            <p className="mt-2 leading-relaxed text-muted">{item.text}</p>
                        </div>
                    );
                })}
            </div>
        </section>
    );
}

const mobileIcons = [MousePointerClick, Languages, CloudDownload];

function MobileBand({ text }: { text: Copy }) {
    return (
        <section className="overflow-hidden bg-linear-to-br from-brand to-brand-strong text-white">
            <div className={`${section} grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-[1.15fr_0.85fr]`}>
                <div className="grid gap-6">
                    <span className="inline-flex size-14 items-center justify-center rounded-2xl bg-white/15">
                        <Smartphone aria-hidden className="size-7" />
                    </span>
                    <h2 className="text-4xl leading-tight font-extrabold text-balance sm:text-5xl">
                        {text.mobile.title}
                    </h2>
                    <p className="max-w-xl text-xl leading-relaxed text-white/90">{text.mobile.text}</p>
                    <ul className="grid gap-3 sm:grid-cols-3">
                        {text.mobile.points.map((point, index) => {
                            const Icon = mobileIcons[index] ?? CircleCheck;

                            return (
                                <li
                                    key={point}
                                    className="flex items-center gap-4 rounded-2xl bg-white/12 p-4 ring-1 ring-white/20 sm:grid sm:content-start sm:gap-3 sm:p-5"
                                >
                                    <span className="inline-flex size-12 shrink-0 items-center justify-center rounded-xl bg-white text-brand-strong">
                                        <Icon aria-hidden className="size-6" />
                                    </span>
                                    <span className="text-lg leading-snug font-bold">{point}</span>
                                </li>
                            );
                        })}
                    </ul>
                </div>
                <PhoneVisual text={text.live} />
            </div>
        </section>
    );
}

function Steps({ text }: { text: Copy }) {
    return (
        <section className={`${section} py-16 sm:py-24`}>
            <h2 className={`${heading} text-center`}>{text.steps.title}</h2>
            <ol className="mt-12 grid gap-6 md:grid-cols-3">
                {text.steps.items.map((item, index) => (
                    <li key={item.title} className="grid justify-items-center gap-3 text-center">
                        <span className="inline-flex size-16 items-center justify-center rounded-full bg-brand text-3xl font-extrabold text-white shadow-lg shadow-brand/25">
                            {index + 1}
                        </span>
                        <h3 className="text-xl font-bold">{item.title}</h3>
                        <p className="max-w-xs text-muted">{item.text}</p>
                    </li>
                ))}
            </ol>
        </section>
    );
}

function Pricing({ text }: { text: Copy }) {
    const { pricing } = text;

    return (
        <section id="pricing" className="scroll-mt-20 bg-surface py-16 sm:py-24">
            <div className={section}>
                <div className="mx-auto max-w-3xl text-center">
                    <h2 className={heading}>{pricing.title}</h2>
                    <p className="mt-4 text-lg text-muted">{pricing.subtitle}</p>
                </div>
                <div className="mx-auto mt-12 grid max-w-4xl gap-6 md:grid-cols-2">
                    {pricing.plans.map((plan) => (
                        <div
                            key={plan.name}
                            className={`relative grid content-start gap-5 rounded-3xl border p-8 ${plan.highlight ? 'border-brand bg-brand-soft/60 shadow-xl shadow-brand/10 ring-2 ring-brand' : 'border-line bg-canvas'}`}
                        >
                            {plan.highlight && (
                                <span className="absolute -top-3.5 start-8 rounded-full bg-brand px-4 py-1 text-sm font-bold text-white">
                                    {pricing.popular}
                                </span>
                            )}
                            <div>
                                <h3 className="text-2xl font-extrabold">{plan.name}</h3>
                                <p className="mt-1 text-muted">{plan.blurb}</p>
                            </div>
                            <p className="flex items-baseline gap-2">
                                <span dir="ltr" className="text-6xl font-extrabold tracking-tight">
                                    {plan.price}
                                </span>
                                <span className="text-lg font-semibold text-muted">
                                    {pricing.currency} / {pricing.perMonth}
                                </span>
                            </p>
                            <ul className="grid gap-3">
                                {plan.features.map((feature) => (
                                    <li key={feature} className="flex items-start gap-3 font-medium">
                                        <Check aria-hidden className="mt-0.5 size-5 shrink-0 text-brand" />
                                        {feature}
                                    </li>
                                ))}
                            </ul>
                            <a
                                href="#join"
                                className={`inline-flex min-h-13 items-center justify-center rounded-xl px-6 text-lg font-bold ${plan.highlight ? 'bg-brand text-white shadow-md hover:bg-brand-strong' : 'border border-line bg-surface hover:bg-canvas'}`}
                            >
                                {pricing.cta}
                            </a>
                        </div>
                    ))}
                </div>
                <p className="mx-auto mt-8 max-w-2xl text-center text-muted">{pricing.note}</p>
            </div>
        </section>
    );
}

function Stories({ text }: { text: Copy }) {
    return (
        <section id="stories" className={`${section} scroll-mt-20 py-16 sm:py-24`}>
            <div className="mx-auto max-w-3xl text-center">
                <h2 className={heading}>{text.stories.title}</h2>
                <p className="mt-4 text-lg text-muted">{text.stories.subtitle}</p>
            </div>
            <div className="mt-12 grid gap-5 md:grid-cols-3">
                {text.stories.items.map((item) => (
                    <figure
                        key={item.name}
                        className="grid content-between gap-6 rounded-3xl border border-line bg-surface p-7"
                    >
                        <blockquote className="text-lg leading-relaxed">
                            <MessageCircle aria-hidden className="mb-3 size-7 text-brand" />“{item.quote}”
                        </blockquote>
                        <figcaption className="flex items-center gap-3">
                            <span className="inline-flex size-11 items-center justify-center rounded-full bg-brand-soft font-bold text-brand-text">
                                {item.name.charAt(0)}
                            </span>
                            <span>
                                <span className="block font-bold">{item.name}</span>
                                <span className="block text-sm text-muted">{item.role}</span>
                            </span>
                        </figcaption>
                    </figure>
                ))}
            </div>
        </section>
    );
}

function Faq({ text }: { text: Copy }) {
    return (
        <section id="faq" className="scroll-mt-20 bg-surface py-16 sm:py-24">
            <div className={`${section} max-w-3xl`}>
                <h2 className={`${heading} text-center`}>{text.faq.title}</h2>
                <div className="mt-10 grid gap-3">
                    {text.faq.items.map((item) => (
                        <details key={item.q} className="group rounded-2xl border border-line bg-canvas px-6 py-1">
                            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 text-lg font-bold">
                                {item.q}
                                <span
                                    aria-hidden
                                    className="text-2xl font-normal text-brand transition-transform group-open:rotate-45"
                                >
                                    +
                                </span>
                            </summary>
                            <p className="pb-5 leading-relaxed text-muted">{item.a}</p>
                        </details>
                    ))}
                </div>
            </div>
        </section>
    );
}

function Join({ text }: { text: Copy }) {
    const { flash } = usePage();
    const joined = flash.status === 'waitlist_joined';

    return (
        <section id="join" className="scroll-mt-16 bg-linear-to-b from-canvas to-brand-soft py-16 sm:py-24">
            <div className={`${section} max-w-2xl`}>
                <div className="rounded-3xl border border-line bg-surface p-7 shadow-xl sm:p-10">
                    {joined ? (
                        <div className="grid justify-items-center gap-3 py-6 text-center">
                            <span className="inline-flex size-16 items-center justify-center rounded-full bg-brand text-white">
                                <Check aria-hidden className="size-8" />
                            </span>
                            <h2 className="text-3xl font-extrabold">{text.join.thanksTitle}</h2>
                            <p className="text-lg text-muted">{text.join.thanksText}</p>
                        </div>
                    ) : (
                        <>
                            <h2 className="text-center text-3xl font-extrabold sm:text-4xl">{text.join.title}</h2>
                            <p className="mt-3 text-center text-lg text-muted">{text.join.subtitle}</p>
                            <Form
                                action="/waitlist"
                                method="post"
                                options={{ preserveScroll: true }}
                                className="mt-8 grid gap-4"
                            >
                                {({ errors, processing }) => (
                                    <>
                                        <Field label={text.join.name} error={errors.name}>
                                            <NameInput name="name" required className="min-h-13 text-lg" />
                                        </Field>
                                        <Field label={text.join.phone} error={errors.phone}>
                                            <PhoneInput
                                                name="phone"
                                                required
                                                placeholder={text.join.phoneHint}
                                                className="min-h-13 text-lg"
                                            />
                                        </Field>
                                        <Field
                                            label={`${text.join.business} (${text.join.optional})`}
                                            error={errors.business}
                                        >
                                            <Input name="business" maxLength={255} className="min-h-13 text-lg" />
                                        </Field>
                                        <Button disabled={processing} className="min-h-14 text-lg font-bold">
                                            {text.join.submit}
                                        </Button>
                                        <p className="text-center text-sm text-muted">{text.join.privacy}</p>
                                    </>
                                )}
                            </Form>
                        </>
                    )}
                </div>
            </div>
        </section>
    );
}

function Footer({ text, locale, loginLabel }: { text: Copy; locale: Locale; loginLabel: string }): ReactNode {
    return (
        <footer className="border-t border-line bg-surface">
            <div className={`${section} flex flex-wrap items-center justify-between gap-4 py-8`}>
                <div className="flex items-center gap-2.5 font-bold">
                    <BrandMark />
                    <span>
                        {brand[locale]}
                        <span className="block text-sm font-normal text-muted">{text.footer.tagline}</span>
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    <LanguageButton locale={locale} />
                    <Link
                        href="/login"
                        className="inline-flex min-h-11 items-center rounded-[10px] px-3 text-[15px] font-semibold hover:bg-canvas"
                    >
                        {loginLabel}
                    </Link>
                </div>
                <p className="w-full text-sm text-muted">
                    © {new Date().getFullYear()} {brand[locale]} · {text.footer.rights}
                </p>
            </div>
        </footer>
    );
}
