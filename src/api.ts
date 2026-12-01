export class ApiError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}

export async function api<T>(path: string, body?: unknown, method?: 'POST' | 'PUT' | 'PATCH' | 'DELETE'): Promise<T> {
  const res = await fetch(path, body === undefined && !method ? undefined : {
    method: method ?? 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body ?? {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError((data as { error?: string }).error ?? 'server_error', res.status);
  return data as T;
}

export const taka = (paisa: number) => `৳ ${(paisa / 100).toLocaleString('bn-BD')}`;

export const ERRORS: Record<string, string> = {
  invalid_email: 'ইমেইল ঠিকানাটি ঠিক নয়।',
  invalid_whatsapp: 'WhatsApp নম্বরটি ঠিক নয়। 01XXXXXXXXX এভাবে লিখুন।',
  out_of_stock: 'দুঃখিত, এই মুহূর্তে স্টক নেই।',
  plan_not_found: 'এই প্রোডাক্টটি এখন পাওয়া যাচ্ছে না।',
  payments_disabled: 'এই মুহূর্তে অনলাইন পেমেন্ট বন্ধ আছে। WhatsApp এ যোগাযোগ করুন।',
  gateway_error: 'পেমেন্ট পেজ খোলা যায়নি। একটু পরে আবার চেষ্টা করুন।',
  not_found: 'কিছু পাওয়া যায়নি। তথ্য মিলিয়ে আবার চেষ্টা করুন।',
  server_error: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।',
  invalid_login: 'ইমেইল বা পাসওয়ার্ড ঠিক নয়।',
  locked: 'অনেকবার ভুল হয়েছে। ১৫ মিনিট পরে আবার চেষ্টা করুন।',
  weak_password: 'পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।',
  invalid_token: 'সেটআপ লিংকটি আর কাজ করছে না (মেয়াদ শেষ বা আগেই ব্যবহার হয়েছে)।',
  name_required: 'নাম লিখুন।',
  category_required: 'ক্যাটাগরি বাছুন।',
  slug_taken: 'এই slug আগে থেকেই আছে। অন্য একটা দিন।',
  plan_invalid: 'প্ল্যানের নাম আর দাম (০-র বেশি) লিখুন।',
  has_orders: 'এতে অর্ডার আছে, তাই মোছা যাবে না। বন্ধ (inactive) করে দিন।',
  in_use: 'এই ক্যাটাগরিতে প্রোডাক্ট আছে, তাই মোছা যাবে না।',
  not_free: 'রিজার্ভ বা বিক্রি হওয়া কী মোছা যায় না।',
  not_deliverable: 'এই অর্ডার এখন ডেলিভারি দেওয়া যাবে না (টাকা আসেনি বা আগেই দেওয়া হয়েছে)।',
  not_refundable: 'শুধু পরিশোধিত অর্ডার রিফান্ড চিহ্নিত করা যায়।',
  no_transaction: 'এই অর্ডারে কোনো পেমেন্টের তথ্য নেই।',
  invalid_setting: 'একটা মান ঠিক নয়। WhatsApp নম্বর 01XXXXXXXXX, রিজার্ভ সময় ৫-১৪৪০ মিনিট।',
  empty: 'কমপক্ষে একটা কী লিখুন।',
  forbidden: 'এই কাজের অনুমতি নেই।',
  bad_image: 'ছবিটি পড়া যায়নি। JPG, PNG বা WebP দিন।',
  image_too_large: 'ছবিটি অনেক বড়। ছোট একটা ছবি দিন।',
  coupon_invalid: 'কোড আর ছাড়ের অঙ্ক ঠিকমতো লিখুন (শতাংশ হলে ১-১০০)।',
  cannot_change_self: 'নিজের অ্যাকাউন্ট নিজে বন্ধ করা বা রোল বদলানো যায় না।',
};
export const errorText = (e: unknown) => ERRORS[e instanceof ApiError ? e.code : 'server_error'] ?? ERRORS.server_error;

export interface Site { settings: Record<string, any>; categories: { id: string; name: string; name_en: string | null; slug: string }[]; email_enabled?: boolean }
export interface ProductCard { id: string; name: string; slug: string; summary: string | null; image_key: string | null; category_name: string; category_name_en: string | null; min_price: number; min_label: string; min_label_en: string | null }
export interface Plan { id: string; label: string; label_en: string | null; price: number; compare_price: number | null; in_stock: boolean }
export interface ProductDetail {
  product: { id: string; name: string; slug: string; summary: string | null; image_key: string | null; description: string | null; features: string[]; summary_en: string | null; description_en: string | null; features_en: string[]; delivery_note_en: string | null; license_type: string; delivery_note: string | null; category_name: string; category_name_en: string | null };
  plans: Plan[];
}
