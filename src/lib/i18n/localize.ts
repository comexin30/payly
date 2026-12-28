import type { Product, ProductVariant } from '@/lib/types';
import type { Locale } from './types';

function nonEmpty(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

const KNOWN_DURATIONS_AR: Record<string, string> = {
  '1 month': 'شهر واحد',
  '1 mo': 'شهر واحد',
  'monthly': 'شهري',
  '2 months': 'شهرين',
  '3 months': '3 شهور',
  '6 months': '6 شهور',
  '1 year': 'سنة كاملة',
  '12 months': '12 شهر',
  'annual': 'سنوي',
  'yearly': 'سنوي',
  'lifetime': 'مدى الحياة',
  'one-time': 'مرة واحدة',
  'one time': 'مرة واحدة',
  'instant': 'فوري',
  '1 week': 'أسبوع واحد',
  '2 weeks': 'أسبوعين',
  '7 days': '7 أيام',
  '14 days': '14 يوم',
  '30 days': '30 يوم',
};

const KNOWN_SHORT_DESC_AR: Record<string, string> = {
  'chatgpt': 'وصول لمزايا الذكاء الاصطناعي والكتابة والتحليل المتقدم بباقة جاهزة وبدفع محلي.',
  'canva': 'تصميم احترافي وقوالب غير محدودة ومزايا Canva Pro جاهزة لشغلك.',
  'spotify': 'موسيقى وبودكاست بدون إعلانات وجودة عالية مع تحميل للاستماع أوفلاين.',
  'youtube': 'مشاهدة بدون إعلانات وتشغيل في الخلفية مع YouTube Music.',
  'netflix': 'أفلام ومسلسلات بأعلى جودة وبدون تقطيع بدفع محلي بالجنيه.',
  'adobe': 'برامج التصميم والمونتاج الإبداعية من Adobe مفعّلة بالكامل.',
  'capcut': 'مزايا المونتاج الاحترافية والفلاتر والتصدير بجودة عالية.',
  'duolingo': 'تعلم اللغات بدون حدود أو إعلانات مع مراجعات ذكية.',
  'notion': 'مساحة عمل منظمة للملاحظات والمهام وإدارة المشاريع بالذكاء الاصطناعي.',
  'cursor': 'محرر كود بالذكاء الاصطناعي لتسريع البرمجة وبناء المشاريع.',
  'claude': 'مساعد ذكي للكتابة والتحليل والبرمجة بقدرات استثنائية.',
  'gemini': 'ذكاء اصطناعي من Google مدمج مع شغلك ومستنداتك.',
  'midjourney': 'توليد صور احترافية عالية الدقة بالذكاء الاصطناعي.',
  'microsoft': 'برامج Office ومساحة تخزين سحابية جاهزة للشغل والدراسة.',
  'pubg': 'شحن شدات PUBG UC مباشرة لحسابك بطريقة آمنة وسريعة.',
  'valorant': 'شحن نقاط Valorant VP مباشرة وبأفضل سعر بالجنيه المصري.',
  'free fire': 'شحن جواهر Free Fire لحسابك بسهولة ومن غير كارت دولي.',
  'roblox': 'شحن Robux أو بطاقات هدايا جاهزة لحسابك فوراً.',
  'playstation': 'بطاقات واشتراكات PlayStation جاهزة للشحن والتفعيل.',
  'xbox': 'بطاقات واشتراكات Xbox Game Pass جاهزة للاستخدام.',
  'steam': 'بطاقات شحن Steam Wallet لشراء الألعاب والإضافات.',
  'google play': 'بطاقات Google Play جاهزة للشحن في المتجر والألعاب.',
  'apple': 'بطاقات Apple وiTunes جاهزة للشحن والاشتراكات.',
  'discord': 'اشتراك Discord Nitro بمزايا البث والرموز وتخصيص الحساب.',
  'telegram': 'اشتراك Telegram Premium بمزايا السرعة والمساحة والملصقات.',
};

const KNOWN_VARIANT_PATTERNS: Array<[RegExp, string]> = [
  [/^personal$/i, 'شخصي'],
  [/^shared$/i, 'مشترك'],
  [/^private$/i, 'خاص'],
  [/^family$/i, 'عائلي'],
  [/^team$/i, 'للفرق'],
  [/^individual$/i, 'فردي'],
  [/^pro$/i, 'برو'],
  [/^plus$/i, 'بلس'],
  [/^premium$/i, 'بريميوم'],
  [/^standard$/i, 'قياسي'],
  [/^basic$/i, 'أساسي'],
  [/^ultra$/i, 'ألترا'],
  [/^max$/i, 'ماكس'],
  [/^new account$/i, 'حساب جديد'],
  [/^existing account$/i, 'تفعيل على حسابي'],
  [/^monthly$/i, 'شهري'],
  [/^yearly|annual$/i, 'سنوي'],
];

export function localizeDuration(duration: string, locale: Locale, durationAr?: string | null): string {
  if (locale !== 'ar') return duration;
  const db = nonEmpty(durationAr);
  if (db) return db;

  const normalized = duration.trim().toLowerCase();
  if (KNOWN_DURATIONS_AR[normalized]) return KNOWN_DURATIONS_AR[normalized];

  const monthsMatch = normalized.match(/^(\d+)\s*months?$/);
  if (monthsMatch) {
    const n = Number(monthsMatch[1]);
    if (n === 1) return 'شهر واحد';
    if (n === 2) return 'شهرين';
    return n <= 10 ? `${n} شهور` : `${n} شهر`;
  }
  const yearsMatch = normalized.match(/^(\d+)\s*years?$/);
  if (yearsMatch) {
    const n = Number(yearsMatch[1]);
    if (n === 1) return 'سنة واحدة';
    if (n === 2) return 'سنتين';
    return `${n} سنوات`;
  }
  const daysMatch = normalized.match(/^(\d+)\s*days?$/);
  if (daysMatch) {
    const n = Number(daysMatch[1]);
    if (n === 1) return 'يوم واحد';
    if (n === 2) return 'يومين';
    return n <= 10 ? `${n} أيام` : `${n} يوم`;
  }
  return duration;
}

export function localizeFulfillmentTime(time: string, locale: Locale, timeAr?: string | null): string {
  if (locale !== 'ar') return time;
  const db = nonEmpty(timeAr);
  if (db) return db;

  const lower = time.trim().toLowerCase();
  if (lower.includes('instant')) return 'تسليم فوري بعد مراجعة التحويل';

  const rangeMatch = lower.match(/(\d+)\s*[–-]\s*(\d+)\s*min/);
  if (rangeMatch) {
    return `${rangeMatch[1]}–${rangeMatch[2]} دقيقة بعد مراجعة التحويل`;
  }
  const hourRangeMatch = lower.match(/(\d+)\s*[–-]\s*(\d+)\s*hour/);
  if (hourRangeMatch) {
    return `${hourRangeMatch[1]}–${hourRangeMatch[2]} ساعة بعد مراجعة التحويل`;
  }
  const singleMinMatch = lower.match(/(\d+)\s*min/);
  if (singleMinMatch) {
    return `خلال ${singleMinMatch[1]} دقيقة بعد مراجعة التحويل`;
  }
  if (lower.includes('same day')) return 'في نفس اليوم بعد مراجعة التحويل';
  if (lower.includes('24 hour')) return 'خلال 24 ساعة بعد مراجعة التحويل';
  if (lower.includes('verification')) return '10–30 دقيقة بعد مراجعة التحويل';
  return time;
}

function fallbackShortDescriptionAr(product: Pick<Product, 'name' | 'slug' | 'category'>): string {
  const haystack = `${product.name} ${product.slug}`.toLowerCase();
  for (const [key, text] of Object.entries(KNOWN_SHORT_DESC_AR)) {
    if (haystack.includes(key)) return text;
  }
  if (product.category === 'In-Game Top-Ups' || product.category === 'Games') {
    return `شحن وخدمات ${product.name} رقمية بدفع محلي بالجنيه المصري ومراجعة يدوية سريعة.`;
  }
  if (product.category === 'Gift Cards') {
    return `بطاقة ${product.name} رقمية جاهزة للاستخدام بدفع محلي عبر InstaPay أو Telda.`;
  }
  if (product.category === 'Accounts') {
    return `حساب ${product.name} رقمي جاهز للتفعيل والاستخدام بدفع محلي بالجنيه.`;
  }
  return `${product.name} متاح الآن عبر Payly بسعر ثابت بالجنيه المصري ومراجعة تحويل يدوية.`;
}

function fallbackVariantNameAr(name: string): string {
  const trimmed = name.trim();
  for (const [pattern, ar] of KNOWN_VARIANT_PATTERNS) {
    if (pattern.test(trimmed)) return ar;
  }
  return trimmed
    .replace(/\b(\d+)\s*months?\b/gi, (_, n) => {
      const num = Number(n);
      if (num === 1) return 'شهر واحد';
      if (num === 2) return 'شهرين';
      return num <= 10 ? `${num} شهور` : `${num} شهر`;
    })
    .replace(/\b(\d+)\s*years?\b/gi, (_, n) => {
      const num = Number(n);
      if (num === 1) return 'سنة';
      if (num === 2) return 'سنتين';
      return `${num} سنوات`;
    })
    .replace(/\bshared\b/gi, 'مشترك')
    .replace(/\bprivate\b/gi, 'خاص')
    .replace(/\bpersonal\b/gi, 'شخصي')
    .replace(/\bfamily\b/gi, 'عائلي')
    .replace(/\bindividual\b/gi, 'فردي')
    .replace(/\bnew account\b/gi, 'حساب جديد')
    .replace(/\bexisting account\b/gi, 'حساب حالي')
    .replace(/\bmonthly\b/gi, 'شهري')
    .replace(/\byearly\b/gi, 'سنوي')
    .replace(/\bannual\b/gi, 'سنوي')
    .replace(/\blifetime\b/gi, 'مدى الحياة');
}

export interface LocalizedProductContent {
  name: string;
  short_description: string;
  description: string;
  duration: string;
  fulfillment_time: string;
  what_you_receive: string;
  conditions: string | null;
}

export function localizeProduct(product: Product, locale: Locale): LocalizedProductContent {
  if (locale !== 'ar') {
    return {
      name: product.name,
      short_description: product.short_description,
      description: product.description,
      duration: product.duration,
      fulfillment_time: product.fulfillment_time,
      what_you_receive: product.what_you_receive,
      conditions: product.conditions,
    };
  }

  const shortDesc = nonEmpty(product.short_description_ar) ?? fallbackShortDescriptionAr(product);
  return {
    name: nonEmpty(product.name_ar) ?? product.name,
    short_description: shortDesc,
    description: nonEmpty(product.description_ar) ?? shortDesc,
    duration: localizeDuration(product.duration, 'ar', product.duration_ar),
    fulfillment_time: localizeFulfillmentTime(product.fulfillment_time, 'ar', product.fulfillment_time_ar),
    what_you_receive:
      nonEmpty(product.what_you_receive_ar) ??
      `تفاصيل التفعيل أو بيانات الطلب الخاصة بـ ${nonEmpty(product.name_ar) ?? product.name} بتتبعتلك على صفحة متابعة الطلب وإيميلك بعد مراجعة التحويل.`,
    conditions:
      nonEmpty(product.conditions_ar) ??
      (nonEmpty(product.conditions)
        ? 'الطلب بيبدأ تجهيزه بعد التأكد اليدوي من التحويل. يرجى التأكد من صحة الإيميل ورقم الواتساب قبل الدفع.'
        : null),
  };
}

export function localizeVariant(
  variant: ProductVariant,
  parent: Product,
  locale: Locale
): LocalizedProductContent {
  if (locale !== 'ar') {
    return {
      name: variant.name,
      short_description: variant.short_description || parent.short_description,
      description: variant.description || parent.description,
      duration: variant.duration,
      fulfillment_time: variant.fulfillment_time,
      what_you_receive: variant.what_you_receive || parent.what_you_receive,
      conditions: variant.conditions ?? parent.conditions,
    };
  }

  const localizedParent = localizeProduct(parent, 'ar');
  return {
    name: nonEmpty(variant.name_ar) ?? fallbackVariantNameAr(variant.name),
    short_description: nonEmpty(variant.short_description_ar) ?? localizedParent.short_description,
    description: nonEmpty(variant.description_ar) ?? localizedParent.description,
    duration: localizeDuration(variant.duration, 'ar', variant.duration_ar),
    fulfillment_time: localizeFulfillmentTime(variant.fulfillment_time, 'ar', variant.fulfillment_time_ar),
    what_you_receive: nonEmpty(variant.what_you_receive_ar) ?? localizedParent.what_you_receive,
    conditions: nonEmpty(variant.conditions_ar) ?? localizedParent.conditions,
  };
}
