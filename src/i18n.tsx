import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

export type Lang = 'en' | 'bn';

// ইংরেজি প্রাথমিক ভাষা; বাংলা দ্বিতীয়। নতুন লেখা যোগ করলে দুই ভাষাতেই দিন।
const en = {
  'nav.home': 'Home',
  'nav.track': 'Track order',
  'lang.label': 'Language',

  'footer.description': 'AI tools, software and subscriptions, with Bangladeshi payment.',
  'footer.shop': 'Shop',
  'footer.allProducts': 'All products',
  'footer.support': 'Support',
  'footer.policies': 'Policies',
  'footer.nav': 'Footer',

  'home.tag': "Bangladesh's digital product shop",
  'home.heroTitle': 'AI tools, software and subscriptions, all in one place',
  'home.heroSubtitle': 'Easy payment, delivery by WhatsApp and email. No account needed.',
  'home.browse': 'Browse products',
  'home.whatsapp': 'Chat on WhatsApp',
  'home.howTitle': 'How to order',
  'home.step1': 'Choose a product',
  'home.step1d': 'Pick the plan and duration.',
  'home.step2': 'Pay',
  'home.step2d': 'Enter just your email and WhatsApp number, then pay with BD Pay.',
  'home.step3': 'Get it delivered',
  'home.step3d': 'By WhatsApp and email.',
  'home.all': 'All',
  'home.products': 'Digital products',
  'home.loadFailed': 'Could not load products. Refresh the page.',
  'home.empty': 'No products in this category yet.',
  'home.order': 'Order',

  'common.loading': 'Loading…',
  'common.notFound': 'Page not found.',
  'common.backHome': 'Back to home',

  'product.missing': 'Product not found.',
  'product.viewAll': 'View all products',
  'product.choose': 'Choose a duration',
  'product.license': 'License type',
  'product.license.official': 'Official',
  'product.license.shared': 'Shared account',
  'product.license.own_email': 'On your own email',
  'product.delivery': 'Delivery',
  'product.deliveryDefault': 'WhatsApp and email',
  'product.stock': 'Stock',
  'product.inStock': 'In stock',
  'product.outOfStock': 'Out of stock',
  'product.orderNow': 'Order now',
  'product.ask': 'Ask on WhatsApp',
  'product.noAccount': 'No account needed. Order with just your email and WhatsApp number.',
  'product.whatYouGet': 'What you get',

  'checkout.title': 'Confirm your order',
  'checkout.intro': 'No account needed. Delivery goes to this email and WhatsApp number.',
  'checkout.email': 'Email',
  'checkout.whatsapp': 'WhatsApp number',
  'checkout.name': 'Name',
  'checkout.optional': '(optional)',
  'checkout.notice': "Next you will go to BD Pay's payment page. Choose a method and send the money there; you will come back here automatically.",
  'checkout.opening': 'Opening payment page…',
  'checkout.pay': 'Pay {amount}',
  'checkout.yourOrder': 'Your order',
  'checkout.total': 'Total',

  'pay.checking': 'Verifying payment…',
  'pay.paid.title': 'Payment successful',
  'pay.paid.body': 'Your order is confirmed. Delivery will be sent by WhatsApp and email.',
  'pay.pending.title': 'Payment is being verified',
  'pay.pending.body': 'We will let you know by WhatsApp and email once it is confirmed. Please do not send the money again.',
  'pay.failed.title': 'Payment was not completed',
  'pay.failed.body': 'This order is still unpaid. If money was deducted, tell us on WhatsApp.',
  'pay.unknown.title': 'Payment status unknown',
  'pay.unknown.body': 'Check the order tracking page in a little while, or tell us on WhatsApp. Do not send the money again.',
  'pay.orderNo': 'Order number',
  'pay.retry': 'Try again',
  'pay.track': 'Track order',
  'pay.help': 'Get help on WhatsApp',

  'track.title': 'Track your order',
  'track.orderNo': 'Order number',
  'track.contact': 'Email or WhatsApp number used on the order',
  'track.searching': 'Searching…',
  'track.submit': 'Check status',
  'track.order': 'Order',
  'track.product': 'Product',
  'track.total': 'Total',
  'track.payment': 'Payment',
  'track.delivery': 'Delivery',
  'status.unpaid': 'Unpaid',
  'status.pending': 'Being verified',
  'status.paid': 'Paid',
  'status.failed': 'Not completed',
  'status.refunded': 'Refunded',
  'delivery.waiting': 'Waiting',
  'delivery.delivered': 'Delivered',
  'delivery.cancelled': 'Cancelled',

  'error.invalid_email': 'That email address is not valid.',
  'error.invalid_whatsapp': 'That WhatsApp number is not valid. Write it as 01XXXXXXXXX.',
  'error.out_of_stock': 'Sorry, this is out of stock right now.',
  'error.plan_not_found': 'This product is not available right now.',
  'error.payments_disabled': 'Online payment is turned off right now. Contact us on WhatsApp.',
  'error.gateway_error': 'Could not open the payment page. Try again in a little while.',
  'error.not_found': 'Nothing found. Check the details and try again.',
  'error.server_error': 'Something went wrong. Try again.',

  'checkout.coupon': 'Coupon code',
  'checkout.apply': 'Apply',
  'checkout.couponApplied': 'Coupon applied: you save {amount}',
  'checkout.subtotal': 'Price',
  'checkout.discount': 'Discount',
  'track.forgot': 'Forgot your order number?',
  'track.forgotIntro': 'Enter the email you ordered with. We will send your recent order numbers to that address.',
  'track.send': 'Email my order numbers',
  'track.sent': 'If there are orders with that email, the numbers are on their way. Check your inbox.',
  'error.invalid_coupon': 'That coupon is not valid for this order.',
  'error.rate_limited': 'Too many attempts. Wait a few minutes and try again.',
  'error.not_available': 'This is not available right now.',
};

const bn: Record<keyof typeof en, string> = {
  'nav.home': 'হোম',
  'nav.track': 'অর্ডার ট্র্যাক',
  'lang.label': 'ভাষা',

  'footer.description': 'AI টুলস, সফটওয়্যার ও সাবস্ক্রিপশন, বাংলাদেশি পেমেন্টে।',
  'footer.shop': 'দোকান',
  'footer.allProducts': 'সব প্রোডাক্ট',
  'footer.support': 'সাপোর্ট',
  'footer.policies': 'নীতি',
  'footer.nav': 'ফুটার',

  'home.tag': 'বাংলাদেশের ডিজিটাল প্রোডাক্ট শপ',
  'home.heroTitle': 'AI টুলস, সফটওয়্যার ও সাবস্ক্রিপশন, এক জায়গায়',
  'home.heroSubtitle': 'সহজ পেমেন্ট, WhatsApp ও ইমেইলে ডেলিভারি। অ্যাকাউন্ট খোলা লাগবে না।',
  'home.browse': 'প্রোডাক্ট দেখুন',
  'home.whatsapp': 'WhatsApp এ কথা বলুন',
  'home.howTitle': 'অর্ডার করবেন যেভাবে',
  'home.step1': 'প্রোডাক্ট বাছুন',
  'home.step1d': 'প্ল্যান ও মেয়াদ ঠিক করুন।',
  'home.step2': 'পেমেন্ট করুন',
  'home.step2d': 'শুধু ইমেইল ও WhatsApp নম্বর দিন, তারপর BD Pay-তে পে করুন।',
  'home.step3': 'ডেলিভারি নিন',
  'home.step3d': 'WhatsApp ও ইমেইলে পাবেন।',
  'home.all': 'সব',
  'home.products': 'ডিজিটাল প্রোডাক্ট',
  'home.loadFailed': 'প্রোডাক্ট লোড করা যায়নি। পেজটি রিফ্রেশ করুন।',
  'home.empty': 'এই ক্যাটাগরিতে এখনো কোনো প্রোডাক্ট নেই।',
  'home.order': 'অর্ডার করুন',

  'common.loading': 'লোড হচ্ছে…',
  'common.notFound': 'পেজটি পাওয়া যায়নি।',
  'common.backHome': 'হোমে ফিরুন',

  'product.missing': 'প্রোডাক্টটি পাওয়া যায়নি।',
  'product.viewAll': 'সব প্রোডাক্ট দেখুন',
  'product.choose': 'মেয়াদ বাছুন',
  'product.license': 'লাইসেন্সের ধরন',
  'product.license.official': 'অফিশিয়াল',
  'product.license.shared': 'শেয়ার্ড অ্যাকাউন্ট',
  'product.license.own_email': 'আপনার নিজের ইমেইলে',
  'product.delivery': 'ডেলিভারি',
  'product.deliveryDefault': 'WhatsApp ও ইমেইল',
  'product.stock': 'স্টক',
  'product.inStock': 'আছে',
  'product.outOfStock': 'শেষ',
  'product.orderNow': 'এখনই অর্ডার করুন',
  'product.ask': 'WhatsApp এ জিজ্ঞেস করুন',
  'product.noAccount': 'অ্যাকাউন্ট লাগবে না। শুধু ইমেইল ও WhatsApp নম্বর দিয়ে অর্ডার করুন।',
  'product.whatYouGet': 'যা পাবেন',

  'checkout.title': 'অর্ডার নিশ্চিত করুন',
  'checkout.intro': 'অ্যাকাউন্ট লাগবে না। ডেলিভারি এই ইমেইল ও WhatsApp নম্বরে যাবে।',
  'checkout.email': 'ইমেইল',
  'checkout.whatsapp': 'WhatsApp নম্বর',
  'checkout.name': 'নাম',
  'checkout.optional': '(ঐচ্ছিক)',
  'checkout.notice': 'পরের ধাপে আপনি BD Pay-এর পেমেন্ট পেজে যাবেন। সেখানে পদ্ধতি বেছে টাকা পাঠান, শেষ হলে নিজে থেকেই এখানে ফিরে আসবেন।',
  'checkout.opening': 'পেমেন্ট পেজ খুলছে…',
  'checkout.pay': '{amount} পেমেন্ট করুন',
  'checkout.yourOrder': 'আপনার অর্ডার',
  'checkout.total': 'মোট',

  'pay.checking': 'পেমেন্ট যাচাই হচ্ছে…',
  'pay.paid.title': 'পেমেন্ট সফল হয়েছে',
  'pay.paid.body': 'আপনার অর্ডার নিশ্চিত। ডেলিভারি WhatsApp ও ইমেইলে পাঠানো হবে।',
  'pay.pending.title': 'পেমেন্ট যাচাই চলছে',
  'pay.pending.body': 'নিশ্চিত হলে WhatsApp ও ইমেইলে জানানো হবে। অনুগ্রহ করে আবার টাকা পাঠাবেন না।',
  'pay.failed.title': 'পেমেন্ট সফল হয়নি',
  'pay.failed.body': 'অর্ডারটি এখনো অপরিশোধিত। টাকা কেটে থাকলে WhatsApp এ জানান।',
  'pay.unknown.title': 'পেমেন্টের অবস্থা জানা যায়নি',
  'pay.unknown.body': 'একটু পরে অর্ডার ট্র্যাক পেজে দেখুন, অথবা WhatsApp এ জানান। আবার টাকা পাঠাবেন না।',
  'pay.orderNo': 'অর্ডার নম্বর',
  'pay.retry': 'আবার চেষ্টা করুন',
  'pay.track': 'অর্ডার ট্র্যাক করুন',
  'pay.help': 'WhatsApp এ সাহায্য নিন',

  'track.title': 'অর্ডার ট্র্যাক করুন',
  'track.orderNo': 'অর্ডার নম্বর',
  'track.contact': 'অর্ডারে দেওয়া ইমেইল বা WhatsApp নম্বর',
  'track.searching': 'খোঁজা হচ্ছে…',
  'track.submit': 'অবস্থা দেখুন',
  'track.order': 'অর্ডার',
  'track.product': 'প্রোডাক্ট',
  'track.total': 'মোট',
  'track.payment': 'পেমেন্ট',
  'track.delivery': 'ডেলিভারি',
  'status.unpaid': 'অপরিশোধিত',
  'status.pending': 'যাচাই চলছে',
  'status.paid': 'পরিশোধিত',
  'status.failed': 'সফল হয়নি',
  'status.refunded': 'রিফান্ড হয়েছে',
  'delivery.waiting': 'অপেক্ষায়',
  'delivery.delivered': 'ডেলিভারি হয়েছে',
  'delivery.cancelled': 'বাতিল',

  'error.invalid_email': 'ইমেইল ঠিকানাটি ঠিক নয়।',
  'error.invalid_whatsapp': 'WhatsApp নম্বরটি ঠিক নয়। 01XXXXXXXXX এভাবে লিখুন।',
  'error.out_of_stock': 'দুঃখিত, এই মুহূর্তে স্টক নেই।',
  'error.plan_not_found': 'এই প্রোডাক্টটি এখন পাওয়া যাচ্ছে না।',
  'error.payments_disabled': 'এই মুহূর্তে অনলাইন পেমেন্ট বন্ধ আছে। WhatsApp এ যোগাযোগ করুন।',
  'error.gateway_error': 'পেমেন্ট পেজ খোলা যায়নি। একটু পরে আবার চেষ্টা করুন।',
  'error.not_found': 'কিছু পাওয়া যায়নি। তথ্য মিলিয়ে আবার চেষ্টা করুন।',
  'error.server_error': 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।',

  'checkout.coupon': 'কুপন কোড',
  'checkout.apply': 'প্রয়োগ করুন',
  'checkout.couponApplied': 'কুপন কাজ করেছে: {amount} ছাড় পাচ্ছেন',
  'checkout.subtotal': 'দাম',
  'checkout.discount': 'ছাড়',
  'track.forgot': 'অর্ডার নম্বর ভুলে গেছেন?',
  'track.forgotIntro': 'যে ইমেইল দিয়ে অর্ডার করেছিলেন সেটা লিখুন। সাম্প্রতিক অর্ডার নম্বরগুলো ওই ঠিকানায় পাঠিয়ে দেব।',
  'track.send': 'অর্ডার নম্বর ইমেইলে পাঠান',
  'track.sent': 'এই ইমেইলে অর্ডার থাকলে নম্বরগুলো পাঠানো হয়েছে। ইনবক্স দেখুন।',
  'error.invalid_coupon': 'এই কুপনটি এই অর্ডারে চলবে না।',
  'error.rate_limited': 'অনেকবার চেষ্টা হয়েছে। কয়েক মিনিট পরে আবার চেষ্টা করুন।',
  'error.not_available': 'এটা এই মুহূর্তে চালু নেই।',
};

const dict = { en, bn };
export type Key = keyof typeof en;

interface I18n {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: Key, vars?: Record<string, string>) => string;
  /** টাকা: পয়সা থেকে, ভাষা অনুযায়ী সংখ্যায় */
  money: (paisa: number) => string;
  /** ডাটাবেসের দুই ভাষার মান থেকে ঠিকটা বাছে; ইংরেজি না থাকলে বাংলাটাই */
  pick: (bnValue: string | null | undefined, enValue: string | null | undefined) => string;
  /** দুই ভাষার তালিকা থেকে ঠিকটা; ইংরেজি খালি হলে বাংলাটাই */
  pickList: (bnList: string[], enList: string[] | undefined) => string[];
  errorText: (e: unknown) => string;
}

const Ctx = createContext<I18n | null>(null);
const STORE = 'productly_lang';

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORE);
    if (saved === 'en' || saved === 'bn') return saved;
  } catch { /* storage বন্ধ থাকলে ডিফল্ট */ }
  return 'en';
}

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try { localStorage.setItem(STORE, l); } catch { /* মনে রাখা না গেলেও কাজ চলবে */ }
  }, []);
  const value = useMemo<I18n>(() => {
    const t: I18n['t'] = (key, vars) => {
      let s: string = dict[lang][key] ?? dict.en[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, v);
      return s;
    };
    return {
      lang, setLang, t,
      money: (paisa) => `৳ ${(paisa / 100).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}`,
      pick: (bnValue, enValue) => (lang === 'en' ? enValue || bnValue : bnValue || enValue) ?? '',
      pickList: (bnList, enList) => (lang === 'en' ? (enList?.length ? enList : bnList) : (bnList.length ? bnList : enList ?? [])),
      errorText: (e) => {
        const code = (e as { code?: string } | null)?.code ?? 'server_error';
        const key = `error.${code}` as Key;
        return key in dict.en ? t(key) : t('error.server_error');
      },
    };
  }, [lang, setLang]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useI18n(): I18n {
  const v = useContext(Ctx);
  if (!v) throw new Error('LangProvider missing');
  return v;
}

/** দুই অংশের টগল: EN | বাংলা। বাছা ভাষাটা গাঢ় দেখায়। */
export function LangToggle() {
  const { lang, setLang, t } = useI18n();
  const opts: [Lang, string][] = [['en', 'EN'], ['bn', 'বাংলা']];
  return (
    <div role="group" aria-label={t('lang.label')} className="flex-none flex p-0.5 rounded-full bg-stone-100 border border-line">
      {opts.map(([code, label]) => (
        <button key={code} type="button" lang={code} aria-pressed={lang === code} onClick={() => setLang(code)}
          className={`min-h-10 min-w-12 px-3 rounded-full text-sm font-semibold cursor-pointer transition-colors motion-reduce:transition-none ${lang === code ? 'bg-ink text-white shadow-sm' : 'bg-transparent text-muted hover:text-ink'}`}>
          {label}
        </button>
      ))}
    </div>
  );
}
