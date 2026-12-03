import { usePage } from '@inertiajs/react';

import type { Locale } from '@/types';

const en = {
    'app.dashboard': 'Dashboard',
    'app.settings': 'Settings',
    'app.company': 'Company',
    'app.members': 'Members',
    'app.roles': 'Roles',
    'app.logout': 'Log out',
    'app.menu': 'Menu',
    'app.close': 'Close',
    'app.switch_company': 'Switch company',
    'app.language': 'العربية',
    'app.save': 'Save',
    'app.cancel': 'Cancel',
    'app.delete': 'Delete',
    'app.edit': 'Edit',
    'app.you': 'You',
    'app.welcome': 'Welcome, :name',
    'app.welcome_body': 'You are working in :company.',

    'auth.login': 'Log in',
    'auth.email': 'Email',
    'auth.password': 'Password',
    'auth.password_confirmation': 'Confirm password',
    'auth.remember': 'Remember me',
    'auth.name': 'Full name',
    'auth.invited_title': 'Join :company',
    'auth.invited_body': 'You have been invited as :role.',
    'auth.existing_account': 'You already have an account. Enter its password to accept.',
    'auth.new_account': 'Create your account to accept.',
    'auth.accept': 'Accept invitation',
    'auth.invitation_invalid': 'This invitation has expired or was already used. Ask for a new one.',

    'company.title': 'Company settings',
    'company.name': 'Company name',
    'company.phone': 'Phone',
    'company.address': 'Address',
    'company.bank_details': 'Bank details',
    'company.locale': 'Language',
    'company.proforma_prefix': 'Proforma prefix',
    'company.invoice_prefix': 'Invoice prefix',

    'members.title': 'Members',
    'members.role': 'Role',
    'members.remove': 'Remove',
    'members.remove_confirm': 'Remove :name from this company?',
    'members.invite': 'Invite a member',
    'members.send_invite': 'Send invitation',
    'members.pending': 'Pending invitations',
    'members.expires': 'Expires :date',
    'members.expired': 'Expired',
    'members.copy_link': 'Copy link',
    'members.copied': 'Copied',
    'members.revoke': 'Revoke',

    'role.Owner': 'Owner',
    'role.Accountant': 'Accountant',
    'role.Staff': 'Staff',
    'roles.title': 'Roles',
    'roles.new': 'New role',
    'roles.name': 'Role name',
    'roles.system': 'System',
    'roles.permissions': 'Permissions',
    'roles.permission_count': ':count permissions',
    'roles.all_permissions': 'All permissions',
    'roles.delete_confirm': 'Delete the :name role?',

    'group.customers': 'Customers',
    'group.products': 'Products',
    'group.invoices': 'Invoices',
    'group.payments': 'Payments',
    'group.expenses': 'Expenses',
    'group.reports': 'Reports',
    'group.tenant': 'Company',
    'permission.customers.view': 'View customers',
    'permission.customers.manage': 'Add, edit and archive customers',
    'permission.products.view': 'View products',
    'permission.products.manage': 'Add and edit products',
    'permission.invoices.view': 'View invoices',
    'permission.invoices.create_edit': 'Create and edit invoices',
    'permission.invoices.finalize': 'Finalize proformas',
    'permission.invoices.void': 'Void invoices',
    'permission.invoices.bulk_export': 'Bulk export PDFs',
    'permission.payments.view': 'View payments',
    'permission.payments.record': 'Record payments',
    'permission.payments.reverse': 'Reverse payments',
    'permission.expenses.view': 'View expenses',
    'permission.expenses.manage': 'Add and edit expenses',
    'permission.reports.view_sales': 'Sales reports',
    'permission.reports.view_profit_loss': 'Profit & loss',
    'permission.tenant.manage_settings': 'Company settings',
    'permission.tenant.manage_members_roles': 'Members and roles',

    'flash.saved': 'Saved.',
    'flash.invitation_sent': 'Invitation sent.',

    'error.required': 'This field is required.',
    'error.email': 'Enter a valid email address.',
    'error.too_long': 'Use at most :value characters.',
    'error.alpha_dash': 'Use letters, numbers, dashes and underscores only.',
    'error.confirmed': 'The passwords do not match.',
    'error.weak_password': 'Use at least 8 characters.',
    'error.taken': 'This name is already used.',
    'error.invalid': 'Choose a valid option.',
    'error.already_member': 'This person is already a member.',
    'error.owner_only': 'Only an owner can do this.',
    'error.last_owner': 'The company must keep at least one owner.',
    'error.owner_role_locked': "The Owner role can't be changed.",
    'error.system_role_locked': "System roles can't be deleted.",
    'error.role_in_use': "Move this role's members to another role first.",
    'error.invitation_expired': 'This invitation has expired or was already used.',
    'error.wrong_password': 'The password is incorrect.',
    'error.no_tenant': "You don't belong to any company yet. Ask an owner for an invitation.",
    'error.credentials': 'These credentials do not match our records.',
    'error.unauthorized': "You don't have permission to do this.",
    'error.not_found': "This page doesn't exist.",
    'error.server': 'Something went wrong. Please try again.',
};

const ar: Record<keyof typeof en, string> = {
    'app.dashboard': 'الرئيسية',
    'app.settings': 'الإعدادات',
    'app.company': 'الشركة',
    'app.members': 'الأعضاء',
    'app.roles': 'الأدوار',
    'app.logout': 'تسجيل الخروج',
    'app.menu': 'القائمة',
    'app.close': 'إغلاق',
    'app.switch_company': 'تبديل الشركة',
    'app.language': 'English',
    'app.save': 'حفظ',
    'app.cancel': 'إلغاء',
    'app.delete': 'حذف',
    'app.edit': 'تعديل',
    'app.you': 'أنت',
    'app.welcome': 'مرحبًا، :name',
    'app.welcome_body': 'أنت تعمل الآن في :company.',

    'auth.login': 'تسجيل الدخول',
    'auth.email': 'البريد الإلكتروني',
    'auth.password': 'كلمة المرور',
    'auth.password_confirmation': 'تأكيد كلمة المرور',
    'auth.remember': 'تذكرني',
    'auth.name': 'الاسم الكامل',
    'auth.invited_title': 'الانضمام إلى :company',
    'auth.invited_body': 'تمت دعوتك بدور «:role».',
    'auth.existing_account': 'لديك حساب بالفعل. أدخل كلمة المرور لقبول الدعوة.',
    'auth.new_account': 'أنشئ حسابك لقبول الدعوة.',
    'auth.accept': 'قبول الدعوة',
    'auth.invitation_invalid': 'انتهت صلاحية هذه الدعوة أو تم استخدامها. اطلب دعوة جديدة.',

    'company.title': 'إعدادات الشركة',
    'company.name': 'اسم الشركة',
    'company.phone': 'الهاتف',
    'company.address': 'العنوان',
    'company.bank_details': 'البيانات المصرفية',
    'company.locale': 'اللغة',
    'company.proforma_prefix': 'بادئة الفاتورة المبدئية',
    'company.invoice_prefix': 'بادئة الفاتورة',

    'members.title': 'الأعضاء',
    'members.role': 'الدور',
    'members.remove': 'إزالة',
    'members.remove_confirm': 'إزالة :name من هذه الشركة؟',
    'members.invite': 'دعوة عضو',
    'members.send_invite': 'إرسال الدعوة',
    'members.pending': 'دعوات قيد الانتظار',
    'members.expires': 'تنتهي :date',
    'members.expired': 'منتهية',
    'members.copy_link': 'نسخ الرابط',
    'members.copied': 'تم النسخ',
    'members.revoke': 'إلغاء الدعوة',

    'role.Owner': 'مالك',
    'role.Accountant': 'محاسب',
    'role.Staff': 'موظف',
    'roles.title': 'الأدوار',
    'roles.new': 'دور جديد',
    'roles.name': 'اسم الدور',
    'roles.system': 'أساسي',
    'roles.permissions': 'الصلاحيات',
    'roles.permission_count': ':count صلاحيات',
    'roles.all_permissions': 'كل الصلاحيات',
    'roles.delete_confirm': 'حذف دور :name؟',

    'group.customers': 'العملاء',
    'group.products': 'المنتجات',
    'group.invoices': 'الفواتير',
    'group.payments': 'المدفوعات',
    'group.expenses': 'المصروفات',
    'group.reports': 'التقارير',
    'group.tenant': 'الشركة',
    'permission.customers.view': 'عرض العملاء',
    'permission.customers.manage': 'إضافة العملاء وتعديلهم وأرشفتهم',
    'permission.products.view': 'عرض المنتجات',
    'permission.products.manage': 'إضافة المنتجات وتعديلها',
    'permission.invoices.view': 'عرض الفواتير',
    'permission.invoices.create_edit': 'إنشاء الفواتير وتعديلها',
    'permission.invoices.finalize': 'اعتماد الفواتير المبدئية',
    'permission.invoices.void': 'إلغاء الفواتير',
    'permission.invoices.bulk_export': 'تصدير ملفات PDF مجمعة',
    'permission.payments.view': 'عرض المدفوعات',
    'permission.payments.record': 'تسجيل المدفوعات',
    'permission.payments.reverse': 'عكس المدفوعات',
    'permission.expenses.view': 'عرض المصروفات',
    'permission.expenses.manage': 'إضافة المصروفات وتعديلها',
    'permission.reports.view_sales': 'تقارير المبيعات',
    'permission.reports.view_profit_loss': 'الأرباح والخسائر',
    'permission.tenant.manage_settings': 'إعدادات الشركة',
    'permission.tenant.manage_members_roles': 'الأعضاء والأدوار',

    'flash.saved': 'تم الحفظ.',
    'flash.invitation_sent': 'تم إرسال الدعوة.',

    'error.required': 'هذا الحقل مطلوب.',
    'error.email': 'أدخل بريدًا إلكترونيًا صحيحًا.',
    'error.too_long': 'الحد الأقصى :value حرفًا.',
    'error.alpha_dash': 'استخدم حروفًا وأرقامًا وشرطات فقط.',
    'error.confirmed': 'كلمتا المرور غير متطابقتين.',
    'error.weak_password': 'استخدم 8 أحرف على الأقل.',
    'error.taken': 'هذا الاسم مستخدم بالفعل.',
    'error.invalid': 'اختر خيارًا صحيحًا.',
    'error.already_member': 'هذا الشخص عضو بالفعل.',
    'error.owner_only': 'هذا الإجراء متاح للمالك فقط.',
    'error.last_owner': 'يجب أن يبقى للشركة مالك واحد على الأقل.',
    'error.owner_role_locked': 'لا يمكن تعديل دور المالك.',
    'error.system_role_locked': 'لا يمكن حذف الأدوار الأساسية.',
    'error.role_in_use': 'انقل أعضاء هذا الدور إلى دور آخر أولًا.',
    'error.invitation_expired': 'انتهت صلاحية هذه الدعوة أو تم استخدامها.',
    'error.wrong_password': 'كلمة المرور غير صحيحة.',
    'error.no_tenant': 'لست عضوًا في أي شركة بعد. اطلب دعوة من المالك.',
    'error.credentials': 'بيانات الدخول غير صحيحة.',
    'error.unauthorized': 'ليست لديك صلاحية للقيام بذلك.',
    'error.not_found': 'هذه الصفحة غير موجودة.',
    'error.server': 'حدث خطأ ما. حاول مرة أخرى.',
};

export type TranslationKey = keyof typeof en;

const dictionaries: Record<Locale, Record<TranslationKey, string>> = { ar, en };

/** Messages the framework writes itself, mapped onto our keys. */
const frameworkMessages: Record<string, TranslationKey> = {
    'These credentials do not match our records.': 'error.credentials',
    'This action is unauthorized.': 'error.unauthorized',
    'Not Found': 'error.not_found',
};

export function translate(locale: Locale, key: string, params: Record<string, string | number> = {}): string {
    const text: string = dictionaries[locale][key as TranslationKey] ?? key;

    return text.replace(/:(\w+)/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Translate a server message key such as `required` or `too_long:255`. */
export function translateMessage(locale: Locale, message: string): string {
    const known = frameworkMessages[message];
    if (known) {
        return translate(locale, known);
    }

    const [key, value = ''] = message.split(':', 2);
    const translationKey = `error.${key}`;

    return translationKey in en ? translate(locale, translationKey, { value }) : message;
}

/** System roles are stored under fixed English names; show them in the reader's language. */
export function translateRole(locale: Locale, name: string): string {
    const key = `role.${name}`;

    return key in en ? translate(locale, key) : name;
}

export function useLocale() {
    const { locale } = usePage().props;

    return {
        locale,
        dir: locale === 'en' ? 'ltr' : 'rtl',
        t: (key: TranslationKey, params?: Record<string, string | number>) => translate(locale, key, params),
        tMessage: (message: string) => translateMessage(locale, message),
        tRole: (name: string) => translateRole(locale, name),
    } as const;
}
