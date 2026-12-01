export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  BDPAY_API_KEY: string; // secret: `wrangler secret put BDPAY_API_KEY`
  BDPAY_BASE_URL: string;
  SITE_URL?: string;
  RESEND_API_KEY?: string; // secret, ঐচ্ছিক: না থাকলে ইমেইল যায় না
  EMAIL_FROM?: string; // যেমন "Productly <orders@productlybd.com>"
  ENVIRONMENT?: string;
}

export interface AdminUser {
  id: string;
  email: string;
  name: string | null;
  role: 'admin' | 'staff';
}

export interface OrderRow {
  id: string;
  order_no: string;
  email: string;
  whatsapp: string;
  total: number;
  currency: string;
  lang: string;
  coupon_id: string | null;
  payment_status: 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
  delivery_status: 'waiting' | 'delivered' | 'cancelled';
  gateway_transaction_id: string | null;
  created_at: string;
  paid_at: string | null;
  delivered_at: string | null;
}
