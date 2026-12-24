import type { Locale } from '@/types';

/** The product name on the public site. Placeholder: replace with the real brand when it is chosen. */
export const brand: Record<Locale, string> = { ar: 'فاتورتي', en: 'Fatoorti' };

export type FeatureIcon =
    | 'invoice'
    | 'payments'
    | 'cashier'
    | 'board'
    | 'people'
    | 'reports'
    | 'print'
    | 'team'
    | 'phone'
    | 'language';

export interface ProjectEntry {
    kind: 'invoice' | 'payment' | 'expense';
    title: string;
    by: string;
    /** In dirhams, like every amount in the app. */
    amount: number;
}

export interface Copy {
    meta: { title: string; description: string };
    nav: { features: string; pricing: string; stories: string; faq: string; join: string };
    hero: {
        kicker: string;
        title: string;
        highlight: string;
        subtitle: string;
        cta: string;
        secondary: string;
        points: string[];
    };
    pains: { title: string; items: { title: string; text: string }[] };
    stats: { value: number; suffix?: string; label: string }[];
    live: {
        board: { hint: string; customers: string[] };
        design: { company: string; logo: string };
        phone: { sent: string; collected: string };
        pay: { invoice: string; customer: string; message: string };
        pos: { walkIn: string; products: { name: string; category: string; price: number }[] };
    };
    projects: {
        label: string;
        title: string;
        text: string;
        points: string[];
        name: string;
        agreedPrice: number;
        entries: ProjectEntry[];
    };
    showcase: {
        demo: 'invoices' | 'pos' | 'payments' | 'design';
        label: string;
        title: string;
        text: string;
        points: string[];
    }[];
    features: { title: string; subtitle: string; items: { icon: FeatureIcon; title: string; text: string }[] };
    steps: { title: string; items: { title: string; text: string }[] };
    mobile: { title: string; text: string; points: string[] };
    pricing: {
        title: string;
        subtitle: string;
        currency: string;
        perMonth: string;
        popular: string;
        cta: string;
        note: string;
        plans: { name: string; price: string; blurb: string; features: string[]; highlight?: boolean }[];
    };
    stories: { title: string; subtitle: string; items: { quote: string; name: string; role: string }[] };
    faq: { title: string; items: { q: string; a: string }[] };
    join: {
        title: string;
        subtitle: string;
        name: string;
        phone: string;
        phoneHint: string;
        business: string;
        optional: string;
        submit: string;
        privacy: string;
        thanksTitle: string;
        thanksText: string;
    };
    footer: { login: string; tagline: string; rights: string };
}

export const copy: Record<Locale, Copy> = {
    ar: {
        meta: {
            title: `${brand.ar} | برنامج فواتير بسيط وسريع للمحلات والشركات الصغيرة`,
            description:
                'أصدر فواتيرك في دقيقة، سجّل دفعات زباينك، وتابع فلوسك من الجوال أو الكمبيوتر. بدون تعقيد وبدون مصاريف مخفية.',
        },
        nav: {
            features: 'المميزات',
            pricing: 'الأسعار',
            stories: 'آراء الناس',
            faq: 'أسئلة شائعة',
            join: 'انضم لقائمة الانتظار',
        },
        hero: {
            kicker: 'برنامج فواتير للمحلات والشركات الصغيرة',
            title: 'فاتورتك في دقيقة.',
            highlight: 'وفلوسك في يدك.',
            subtitle:
                'اترك الدفتر والإكسل. أصدر فواتيرك، سجّل مين دفع ومين باقي عليه، وشوف حسابك كله في مكان واحد. بسيط، سريع، وبدون مصاريف مخفية.',
            cta: 'انضم لقائمة الانتظار',
            secondary: 'شوف كيف يخدم',
            points: ['بدون رسوم تأسيس', 'بدون عقود', 'عربي وإنجليزي', 'يخدم على الجوال'],
        },
        stats: [
            { value: 1200, suffix: '+', label: 'عميل يشتغل بالبرنامج' },
            { value: 85000, suffix: '+', label: 'فاتورة صدرت' },
            { value: 4, suffix: ' دقائق', label: 'متوسط الوقت لأول فاتورة' },
            { value: 99, suffix: '%', label: 'فواتير تتحصل بدون تعقيد' },
        ],
        live: {
            board: {
                hint: 'اضغط الزر على أي فاتورة وحرّكها بنفسك',
                customers: ['شركة البحر', 'مكتب الفرسان', 'سالم بن عمران', 'فاطمة الزروق', 'أحمد المبروك'],
            },
            design: { company: 'مؤسسة النور', logo: 'شعارك' },
            phone: { sent: 'الإيصال وصل للزبون على الواتساب', collected: 'تم تحصيله' },
            pay: {
                invoice: 'INV-0042',
                customer: 'شركة الأفق للمقاولات',
                message: 'تفضل فاتورتك، وتقدر تنزلها من الرابط.',
            },
            pos: {
                walkIn: 'زبون عابر',
                products: [
                    { name: 'إسمنت 50 كجم', category: 'مواد بناء', price: 24_000 },
                    { name: 'دهان 18 لتر', category: 'دهانات', price: 185_000 },
                    { name: 'بلاط 60×60', category: 'بلاط', price: 45_000 },
                    { name: 'مصباح LED', category: 'كهرباء', price: 6_500 },
                ],
            },
        },
        pains: {
            title: 'تعبت من الدفتر والإكسل؟',
            items: [
                {
                    title: 'فواتير مبعثرة',
                    text: 'ورقة هنا وملف هناك، وكل ما تبي فاتورة قديمة تضيع نص ساعة تدور عليها.',
                },
                {
                    title: 'شكون دفع وشكون باقي عليه؟',
                    text: 'تحسب في راسك ولا في ورقة، وفي الآخر فلوس تتنسى وزباين تتحرج منهم.',
                },
                { title: 'وقتك يروح في الحساب', text: 'بدل ما تخدم زباينك، تقعد تجمع وتطرح وتعيد الكتابة.' },
            ],
        },
        projects: {
            label: 'المشاريع',
            title: 'اعرف كل مشروع كم ربّحك',
            text: 'اجمع فواتير ومصروفات الشغل الواحد في مشروع: تجديد بيت، ولا طباعة لفعالية مدرسة. وتشوف كم فوترت، كم قبضت، كم صرفت، وكم ربحت.',
            points: [
                'الربح يتحسب لوحده مع كل فاتورة ومصروف',
                'مشروع واحد وفواتيره لأكثر من زبون',
                'حدد السعر المتفق عليه وتابع الباقي للفوترة',
            ],
            name: 'اليوم المفتوح للمدرسة',
            agreedPrice: 20_000_000,
            entries: [
                { kind: 'invoice', title: 'لافتات وقمصان', by: 'مدرسة النور', amount: 12_000_000 },
                { kind: 'expense', title: 'ورق وحبر', by: 'مصروف', amount: 1_500_000 },
                { kind: 'payment', title: 'دفعة', by: 'مدرسة النور', amount: 8_000_000 },
                { kind: 'invoice', title: 'مطويات', by: 'شركة البحر، الراعي', amount: 3_000_000 },
                { kind: 'expense', title: 'توصيل', by: 'مصروف', amount: 500_000 },
                { kind: 'payment', title: 'دفعة', by: 'شركة البحر، الراعي', amount: 3_000_000 },
            ],
        },
        showcase: [
            {
                demo: 'invoices',
                label: 'الفواتير',
                title: 'كل فواتيرك مرتبة وواضحة',
                text: 'ابدأ بفاتورة مبدئية، وحوّلها لنهائية بضغطة واحدة. الرقم يجي لوحده، والحالة واضحة: مبدئية، نهائية، مدفوعة.',
                points: ['ترقيم تلقائي للفواتير', 'بحث سريع بالرقم أو اسم الزبون', 'تعرف الباقي على كل زبون في لحظة'],
            },
            {
                demo: 'pos',
                label: 'نقطة البيع',
                title: 'كاشير سريع للبيع المباشر',
                text: 'اختار المنتجات، اضغط تحصيل، وخلاص. كل عملية بيع تتحفظ كفاتورة مدفوعة بدون ما تعيد الكتابة.',
                points: [
                    'زبون عابر جاهز من الأول',
                    'الدفع كاش، وتفتح باقي الطرق وقت ما تبي',
                    'الفاتورة تنحفظ وتتطبع في ثواني',
                ],
            },
            {
                demo: 'payments',
                label: 'التحصيل',
                title: 'تحصيل الدفعات خطوة خطوة',
                text: 'كل دفعة تنسجل، والباقي يتحسب لوحده. أول ما يكتمل المبلغ تتقفل الفاتورة.',
                points: [
                    'دفعة على مرات: كاش، بطاقة، أو تحويل',
                    'الحالة تتغير لمدفوعة لوحدها',
                    'ابعت للزبون رابط فاتورته',
                ],
            },
            {
                demo: 'design',
                label: 'التصميم',
                title: 'فاتورة بشكل محلك',
                text: 'حط شعارك واختار قالب جاهز، ولا ارفع تصميمك الخاص. الفاتورة تطلع باسمك وبالشكل اللي يعجبك.',
                points: [
                    'شعارك على كل فاتورة',
                    'ثلاثة قوالب جاهزة: بسيط، كلاسيكي، وإيصال',
                    'تصميم خاص بيك، والذكاء الاصطناعي يساعدك فيه',
                ],
            },
        ],
        features: {
            title: 'كل اللي تحتاجه، وبس اللي تحتاجه',
            subtitle: 'ما حطينا ميزات كثيرة تتوه فيها. حطينا اللي يخلي شغلك اليومي أسهل.',
            items: [
                { icon: 'invoice', title: 'فواتير مبدئية ونهائية', text: 'جهّز عرض السعر وحوّله لفاتورة نهائية بضغطة.' },
                {
                    icon: 'payments',
                    title: 'دفعات كاملة وجزئية',
                    text: 'كاش، بطاقة، شيك أو تحويل. والبرنامج يحسب الباقي.',
                },
                { icon: 'people', title: 'زباينك ومنتجاتك', text: 'سجّلهم مرة وحدة وتلقاهم في أي فاتورة بسرعة.' },
                { icon: 'reports', title: 'تقارير واضحة', text: 'كم بعت؟ كم قبضت؟ كم صرفت؟ والربح والخسارة في صفحة.' },
                {
                    icon: 'print',
                    title: 'طباعة وملف PDF',
                    text: 'فاتورة نظيفة بالعربي، بقوالب جاهزة تطبعها أو ترسلها.',
                },
                { icon: 'team', title: 'فريقك وصلاحياتهم', text: 'ضيف موظفينك وحدد شنو يقدر كل واحد يعمله.' },
            ],
        },
        steps: {
            title: 'تبدأ في ثلاث خطوات',
            items: [
                { title: 'اكتب بيانات محلك', text: 'الاسم والشعار والعملة، في دقيقتين.' },
                { title: 'أضف زباينك ومنتجاتك', text: 'تضيفهم يدوي، أو من أول فاتورة تعملها.' },
                { title: 'أصدر أول فاتورة', text: 'اختار الزبون والمنتجات، وخلاص. فاتورتك جاهزة.' },
            ],
        },
        mobile: {
            title: 'في الجوال، كأنه في الكمبيوتر',
            text: 'سواء في المحل أو عند الزبون، كل شي يخدم على شاشة الجوال: فاتورة، تحصيل، وبحث.',
            points: ['أزرار كبيرة وواضحة', 'يشتغل عربي من اليمين لليسار', 'ما تحتاج تحمّل أي تطبيق'],
        },
        pricing: {
            title: 'أسعار واضحة، وما فيها مفاجآت',
            subtitle: 'تدفع اشتراك شهري واحد. ما في رسوم تأسيس، وما في رسوم مخفية، وتقدر تلغي أي وقت.',
            currency: 'د.ل',
            perMonth: 'في الشهر',
            popular: 'الأكثر طلباً',
            cta: 'انضم لقائمة الانتظار',
            note: 'الأسعار بالدينار الليبي وشاملة كل شي. من ينضم لقائمة الانتظار نتواصل معه أول بأول.',
            plans: [
                {
                    name: 'الأساسية',
                    price: '39',
                    blurb: 'للمحل الصغير وصاحب الشغل المستقل.',
                    features: [
                        'فواتير غير محدودة',
                        'زباين ومنتجات غير محدودة',
                        'تسجيل الدفعات الكاملة والجزئية',
                        'التقارير وملفات PDF',
                        'مستخدمان',
                    ],
                },
                {
                    name: 'الأعمال',
                    price: '79',
                    blurb: 'للشركة اللي فيها فريق ويبي سرعة أكثر.',
                    features: [
                        'كل ما في الأساسية',
                        'نقطة البيع (الكاشير)',
                        'لوحة الفواتير',
                        'حتى 10 مستخدمين مع صلاحيات',
                        'أولوية في الدعم',
                    ],
                    highlight: true,
                },
            ],
        },
        stories: {
            title: 'شنو يقولو اللي جرّبوه',
            subtitle: 'ناس تشتغل بالفواتير كل يوم، وتبي شغلها يمشي أسهل.',
            items: [
                {
                    quote: 'كنت نكتب الفواتير في الإكسل وأضيع وقت في آخر الشهر أجمع مين دفع. اليوم أشوف الباقي على كل زبون من الشاشة الأولى.',
                    name: 'صاحب محل مواد بناء',
                    role: 'طرابلس',
                },
                {
                    quote: 'الكاشير سريع وما فيه تعقيد. الموظف الجديد تعلّمه في عشر دقايق، والفاتورة تنحفظ لوحدها.',
                    name: 'مدير محل قطع غيار',
                    role: 'مصراتة',
                },
                {
                    quote: 'أحسن حاجة إنه بالعربي وعلى الجوال. نرسل الفاتورة للزبون وهو عند باب المحل.',
                    name: 'صاحبة مشروع تجهيزات مكتبية',
                    role: 'بنغازي',
                },
            ],
        },
        faq: {
            title: 'أسئلة يسألوها الناس',
            items: [
                { q: 'هل في رسوم مخفية؟', a: 'لا. تدفع الاشتراك الشهري وبس. ما في رسوم تأسيس ولا رسوم على كل فاتورة.' },
                {
                    q: 'هل يخدم على الجوال؟',
                    a: 'نعم. البرنامج مصمم للجوال من الأساس، وتفتحه من المتصفح بدون تحميل أي شي.',
                },
                {
                    q: 'هل بياناتي محمية؟',
                    a: 'كل شركة لها بياناتها المنفصلة، وما يشوفها غيرك وغير الموظفين اللي تضيفهم.',
                },
                {
                    q: 'متى أقدر أبدأ؟',
                    a: 'نفتح التسجيل تدريجياً. سجّل في قائمة الانتظار ونتواصل معك على الواتساب أول ما يجي دورك.',
                },
            ],
        },
        join: {
            title: 'كن من أول المستخدمين',
            subtitle: 'اترك اسمك ورقمك ونتواصل معك على الواتساب أول ما يفتح التسجيل. ما نطلب منك أي دفع الحين.',
            name: 'اسمك',
            phone: 'رقم الواتساب',
            phoneHint: '0912345678',
            business: 'اسم المحل أو الشركة',
            optional: 'اختياري',
            submit: 'سجّلني في القائمة',
            privacy: 'نستخدم رقمك للتواصل معك بخصوص البرنامج فقط.',
            thanksTitle: 'تم تسجيلك، شكراً!',
            thanksText: 'نتواصل معك على الواتساب أول ما يفتح التسجيل.',
        },
        footer: { login: 'تسجيل الدخول', tagline: 'برنامج فواتير بسيط وسريع', rights: 'جميع الحقوق محفوظة' },
    },
    en: {
        meta: {
            title: `${brand.en} | Simple, fast invoicing for small shops and businesses`,
            description:
                'Issue invoices in a minute, record customer payments, and keep track of your money from your phone or computer. No complexity, no hidden costs.',
        },
        nav: { features: 'Features', pricing: 'Pricing', stories: 'Stories', faq: 'FAQ', join: 'Join the waitlist' },
        hero: {
            kicker: 'Invoicing for shops and small businesses',
            title: 'Your invoice in a minute.',
            highlight: 'Your money in your hands.',
            subtitle:
                'Leave the notebook and the spreadsheet behind. Issue invoices, see who paid and who still owes you, and keep your accounts in one place. Simple, fast, and no hidden costs.',
            cta: 'Join the waitlist',
            secondary: 'See how it works',
            points: ['No setup fees', 'No contracts', 'Arabic and English', 'Works on your phone'],
        },
        stats: [
            { value: 1200, suffix: '+', label: 'businesses on the app' },
            { value: 85000, suffix: '+', label: 'invoices issued' },
            { value: 4, suffix: ' min', label: 'average time to a first invoice' },
            { value: 99, suffix: '%', label: 'invoices collected without fuss' },
        ],
        live: {
            board: {
                hint: 'Press a button on any invoice to move it yourself',
                customers: ['Al Bahr Co.', 'Al Forsan Office', 'Salem Omran', 'Fatma Zarrouk', 'Ahmed Mabrouk'],
            },
            design: { company: 'Al Noor Supplies', logo: 'Your logo' },
            phone: { sent: 'Receipt sent on WhatsApp', collected: 'Collected' },
            pay: {
                invoice: 'INV-0042',
                customer: 'Al Ufuq Contracting',
                message: 'Here is your invoice. You can download it from the link.',
            },
            pos: {
                walkIn: 'Walk-in customer',
                products: [
                    { name: 'Cement 50kg', category: 'Building', price: 24_000 },
                    { name: 'Wall paint 18L', category: 'Paint', price: 185_000 },
                    { name: 'Tiles 60×60', category: 'Tiles', price: 45_000 },
                    { name: 'LED bulb', category: 'Electrical', price: 6_500 },
                ],
            },
        },
        pains: {
            title: 'Tired of notebooks and spreadsheets?',
            items: [
                {
                    title: 'Invoices everywhere',
                    text: 'A paper here, a file there, and half an hour lost every time you need an old invoice.',
                },
                {
                    title: 'Who paid and who still owes?',
                    text: 'You keep it in your head or on a scrap of paper, and money gets forgotten.',
                },
                {
                    title: 'Your time goes on bookkeeping',
                    text: 'Instead of serving customers, you add, subtract and retype.',
                },
            ],
        },
        projects: {
            label: 'Projects',
            title: 'Know what every job earns you',
            text: 'Group the invoices and expenses of one job into a project: a home renovation, or the printing for a school event. See what you invoiced, collected, spent and made.',
            points: [
                'Profit updates with every invoice and expense',
                'One project can bill several customers',
                'Set the agreed price and see what is left to invoice',
            ],
            name: 'School open day',
            agreedPrice: 20_000_000,
            entries: [
                { kind: 'invoice', title: 'Banners and shirts', by: 'Al Noor School', amount: 12_000_000 },
                { kind: 'expense', title: 'Paper and ink', by: 'Expense', amount: 1_500_000 },
                { kind: 'payment', title: 'Payment', by: 'Al Noor School', amount: 8_000_000 },
                { kind: 'invoice', title: 'Flyers', by: 'Al Bahr Co., sponsor', amount: 3_000_000 },
                { kind: 'expense', title: 'Delivery', by: 'Expense', amount: 500_000 },
                { kind: 'payment', title: 'Payment', by: 'Al Bahr Co., sponsor', amount: 3_000_000 },
            ],
        },
        showcase: [
            {
                demo: 'invoices',
                label: 'Invoices',
                title: 'Every invoice, tidy and clear',
                text: 'Start with a proforma and turn it into a final invoice in one click. Numbers come automatically and the status is always clear: proforma, final, paid.',
                points: [
                    'Automatic invoice numbering',
                    'Quick search by number or customer',
                    'See what each customer owes in a glance',
                ],
            },
            {
                demo: 'pos',
                label: 'Point of sale',
                title: 'A quick till for walk-in sales',
                text: 'Pick the products, tap collect, and you are done. Every sale is saved as a paid invoice with no retyping.',
                points: [
                    'A walk-in customer ready from the start',
                    'Cash by default, other methods when you want them',
                    'Invoice saved and printable in seconds',
                ],
            },
            {
                demo: 'payments',
                label: 'Payments',
                title: 'Collect payments step by step',
                text: 'Every payment is recorded and the balance is worked out for you. When it is covered, the invoice closes.',
                points: [
                    'Pay in parts: cash, card or bank transfer',
                    'The status turns to paid by itself',
                    'Send the customer a link to their invoice',
                ],
            },
            {
                demo: 'design',
                label: 'Design',
                title: 'Invoices that look like your business',
                text: 'Add your logo and pick a ready template, or upload a layout of your own. Every invoice goes out with your name on it, looking the way you like.',
                points: [
                    'Your logo on every invoice',
                    'Three ready templates: minimal, classic and receipt',
                    'Your own design, with an AI assistant to help',
                ],
            },
        ],
        features: {
            title: 'Everything you need, and only that',
            subtitle: 'We did not pile on features to get lost in. We built what makes the daily work easier.',
            items: [
                {
                    icon: 'invoice',
                    title: 'Proforma and final invoices',
                    text: 'Prepare a quote and turn it into a final invoice in one click.',
                },
                {
                    icon: 'payments',
                    title: 'Full and partial payments',
                    text: 'Cash, card, cheque or transfer. The app works out the balance.',
                },
                {
                    icon: 'people',
                    title: 'Customers and products',
                    text: 'Save them once and find them fast on any invoice.',
                },
                {
                    icon: 'reports',
                    title: 'Clear reports',
                    text: 'How much did you sell, collect and spend? Profit and loss on one page.',
                },
                {
                    icon: 'print',
                    title: 'Print and PDF',
                    text: 'A clean invoice in Arabic, with ready templates to print or send.',
                },
                {
                    icon: 'team',
                    title: 'Your team and their access',
                    text: 'Add your staff and choose what each person can do.',
                },
            ],
        },
        steps: {
            title: 'Start in three steps',
            items: [
                { title: 'Enter your business details', text: 'Name, logo and currency, in two minutes.' },
                { title: 'Add customers and products', text: 'Add them by hand, or as you make your first invoice.' },
                { title: 'Issue your first invoice', text: 'Pick the customer and products, and it is ready.' },
            ],
        },
        mobile: {
            title: 'On your phone, just like on a computer',
            text: 'In the shop or at the customer, everything works on a phone screen: invoicing, collecting and searching.',
            points: ['Big, clear buttons', 'Right-to-left Arabic done properly', 'No app to download'],
        },
        pricing: {
            title: 'Clear prices, no surprises',
            subtitle: 'One monthly subscription. No setup fee, no hidden fees, and you can cancel any time.',
            currency: 'LYD',
            perMonth: 'per month',
            popular: 'Most popular',
            cta: 'Join the waitlist',
            note: 'Prices are in Libyan dinars and include everything. We contact people on the waitlist in order.',
            plans: [
                {
                    name: 'Essential',
                    price: '39',
                    blurb: 'For a small shop or a one-person business.',
                    features: [
                        'Unlimited invoices',
                        'Unlimited customers and products',
                        'Full and partial payments',
                        'Reports and PDF files',
                        'Two users',
                    ],
                },
                {
                    name: 'Business',
                    price: '79',
                    blurb: 'For a company with a team that wants more speed.',
                    features: [
                        'Everything in Essential',
                        'Point of sale (the till)',
                        'Invoice board',
                        'Up to 10 users with permissions',
                        'Priority support',
                    ],
                    highlight: true,
                },
            ],
        },
        stories: {
            title: 'What people say',
            subtitle: 'People who work with invoices every day and want it to be easier.',
            items: [
                {
                    quote: 'I wrote invoices in a spreadsheet and lost time at month end working out who had paid. Now I see what each customer owes on the first screen.',
                    name: 'Building-materials shop owner',
                    role: 'Tripoli',
                },
                {
                    quote: 'The till is quick and simple. A new employee learns it in ten minutes, and the invoice saves itself.',
                    name: 'Spare-parts shop manager',
                    role: 'Misrata',
                },
                {
                    quote: 'The best part is that it is in Arabic and on the phone. I send the invoice while the customer is still at the door.',
                    name: 'Office-supplies business owner',
                    role: 'Benghazi',
                },
            ],
        },
        faq: {
            title: 'Questions people ask',
            items: [
                {
                    q: 'Are there hidden fees?',
                    a: 'No. You pay the monthly subscription and that is all. No setup fee and no fee per invoice.',
                },
                {
                    q: 'Does it work on a phone?',
                    a: 'Yes. It is designed for the phone first, and opens in the browser with nothing to download.',
                },
                {
                    q: 'Is my data protected?',
                    a: 'Every company has its own separate data, and only you and the staff you add can see it.',
                },
                {
                    q: 'When can I start?',
                    a: 'We open sign-up gradually. Join the waitlist and we will message you on WhatsApp when your turn comes.',
                },
            ],
        },
        join: {
            title: 'Be one of the first',
            subtitle:
                'Leave your name and number and we will message you on WhatsApp when sign-up opens. We ask for no payment now.',
            name: 'Your name',
            phone: 'WhatsApp number',
            phoneHint: '0912345678',
            business: 'Shop or company name',
            optional: 'optional',
            submit: 'Put me on the list',
            privacy: 'We only use your number to contact you about the app.',
            thanksTitle: 'You are on the list, thank you!',
            thanksText: 'We will message you on WhatsApp as soon as sign-up opens.',
        },
        footer: { login: 'Log in', tagline: 'Simple, fast invoicing', rights: 'All rights reserved' },
    },
};
