import type { CustomerAccountType, FulfillmentMethod, OrderStatus } from '@/lib/types';
import type { Locale } from './types';

export function translateCategory(category: string, locale: Locale): string {
  if (locale !== 'ar') return category;
  switch (category) {
    case 'Subscriptions':
      return 'الاشتراكات';
    case 'Accounts':
      return 'الحسابات الرقمية';
    case 'In-Game Top-Ups':
      return 'شحن الألعاب';
    case 'Gift Cards':
      return 'بطاقات الهدايا';
    case 'AI & Productivity':
      return 'الذكاء الاصطناعي والإنتاجية';
    case 'Design & Creative':
      return 'التصميم والإبداع';
    case 'Music & Audio':
      return 'الموسيقى والصوتيات';
    case 'Entertainment':
      return 'الترفيه';
    case 'Education':
    case 'Learning':
      return 'التعليم';
    case 'Development':
      return 'البرمجة والتطوير';
    case 'Security':
      return 'الحماية والأمان';
    case 'Games':
      return 'الألعاب';
    case 'Others':
      return 'أخرى';
    default:
      return category;
  }
}

export function translateOrderStatus(status: OrderStatus, locale: Locale): string {
  if (locale !== 'ar') {
    const en: Record<OrderStatus, string> = {
      pending_payment: 'Pending payment',
      payment_verification: 'Payment verification',
      payment_confirmed: 'Payment confirmed',
      processing: 'Processing',
      fulfilled: 'Fulfilled',
      completed: 'Completed',
      cancelled: 'Cancelled',
      refunded: 'Refunded',
    };
    return en[status];
  }
  const ar: Record<OrderStatus, string> = {
    pending_payment: 'في انتظار الدفع',
    payment_verification: 'جاري مراجعة التحويل',
    payment_confirmed: 'تم تأكيد الدفع',
    processing: 'جاري التجهيز',
    fulfilled: 'تم التوصيل',
    completed: 'مكتمل',
    cancelled: 'ملغي',
    refunded: 'تم الاسترداد',
  };
  return ar[status];
}

export function translateAccountType(type: CustomerAccountType, locale: Locale): string {
  if (locale === 'ar') {
    return type === 'new' ? 'حساب جديد' : 'تفعيل على حسابي الحالي';
  }
  return type === 'new' ? 'New account' : 'Activate on existing account';
}

export function translateFulfillmentMethod(method: FulfillmentMethod, locale: Locale): string {
  if (locale !== 'ar') {
    const en: Record<FulfillmentMethod, string> = {
      account_invite: 'Account invite',
      activation_code: 'Activation code',
      gift_link: 'Gift link',
      subscription_activation: 'Subscription activation',
      manual_setup: 'Manual account setup',
      other: 'Other',
    };
    return en[method];
  }
  const ar: Record<FulfillmentMethod, string> = {
    account_invite: 'دعوة للحساب',
    activation_code: 'كود تفعيل',
    gift_link: 'رابط هدية',
    subscription_activation: 'تفعيل الاشتراك',
    manual_setup: 'تجهيز يدوي للحساب',
    other: 'أخرى',
  };
  return ar[method];
}

export function translateSupportStatus(
  status: 'open' | 'in_progress' | 'resolved' | 'closed',
  locale: Locale
): string {
  if (locale !== 'ar') {
    const en = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', closed: 'Closed' };
    return en[status];
  }
  const ar = { open: 'مفتوحة', in_progress: 'قيد المراجعة', resolved: 'تم الحل', closed: 'مغلقة' };
  return ar[status];
}
