import type { Env } from './types';

type Lang = 'en' | 'bn';
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
const money = (paisa: number, lang: Lang) => `৳ ${(paisa / 100).toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US')}`;

export const emailEnabled = (env: Env) => Boolean(env.RESEND_API_KEY && env.EMAIL_FROM);

// ইমেইল পাঠানো ব্যর্থ হলে অর্ডার বা পেমেন্ট আটকায় না; শুধু লগ হয়।
async function send(env: Env, to: string, subject: string, lines: string[]): Promise<boolean> {
  if (!emailEnabled(env)) return false;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;line-height:1.6;color:#1C1917;max-width:560px">${lines
    .map((l) => (l === '' ? '<br>' : `<p style="margin:0 0 10px">${esc(l).replace(/\n/g, '<br>')}</p>`)).join('')}</div>`;
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: env.EMAIL_FROM, to, subject, html, text: lines.join('\n') }),
    });
    if (!res.ok) console.error('email failed', res.status, await res.text());
    return res.ok;
  } catch (e) {
    console.error('email error', e);
    return false;
  }
}

interface OrderInfo { order_no: string; email: string; total: number; lang: string }
const L = (o: { lang: string }): Lang => (o.lang === 'bn' ? 'bn' : 'en');

export function orderCreatedEmail(env: Env, o: OrderInfo, item: string, origin: string) {
  const bn = L(o) === 'bn';
  return send(env, o.email, bn ? `আপনার অর্ডার ${o.order_no}` : `Your order ${o.order_no}`, bn
    ? [`আপনার অর্ডার নম্বর: ${o.order_no}`, `প্রোডাক্ট: ${item}`, `মোট: ${money(o.total, 'bn')}`, '',
       'পেমেন্ট শেষ হলে আরেকটি ইমেইল পাবেন। এই নম্বরটি রেখে দিন; অর্ডারের অবস্থা দেখতে লাগবে।', `অর্ডার ট্র্যাক: ${origin}/track`]
    : [`Your order number: ${o.order_no}`, `Product: ${item}`, `Total: ${money(o.total, 'en')}`, '',
       'You will get another email once payment is complete. Keep this number; you need it to check your order.', `Track your order: ${origin}/track`]);
}

export function paymentPaidEmail(env: Env, o: OrderInfo, origin: string) {
  const bn = L(o) === 'bn';
  return send(env, o.email, bn ? `পেমেন্ট পাওয়া গেছে: ${o.order_no}` : `Payment received: ${o.order_no}`, bn
    ? [`অর্ডার ${o.order_no}-এর পেমেন্ট (${money(o.total, 'bn')}) আমরা পেয়েছি।`, 'ডেলিভারি WhatsApp ও ইমেইলে পাঠানো হবে।', `অর্ডার ট্র্যাক: ${origin}/track`]
    : [`We received your payment (${money(o.total, 'en')}) for order ${o.order_no}.`, 'Delivery will be sent by WhatsApp and email.', `Track your order: ${origin}/track`]);
}

export function deliveredEmail(env: Env, o: OrderInfo, payload: string) {
  const bn = L(o) === 'bn';
  return send(env, o.email, bn ? `আপনার অর্ডার ডেলিভারি হয়েছে: ${o.order_no}` : `Your order is delivered: ${o.order_no}`, bn
    ? [`অর্ডার ${o.order_no} ডেলিভারি হয়েছে।`, ...(payload ? ['', payload] : [])]
    : [`Order ${o.order_no} has been delivered.`, ...(payload ? ['', payload] : [])]);
}

export function orderReminderEmail(env: Env, email: string, orders: { order_no: string; created_at: string }[], lang: Lang, origin: string) {
  const bn = lang === 'bn';
  const list = orders.map((o) => `${o.order_no} (${o.created_at.slice(0, 10)})`).join('\n');
  return send(env, email, bn ? 'আপনার Productly অর্ডার নম্বর' : 'Your Productly order numbers', bn
    ? ['এই ইমেইল দিয়ে করা সাম্প্রতিক অর্ডারগুলো:', list, '', `অর্ডার ট্র্যাক: ${origin}/track`, 'আপনি এটা না চেয়ে থাকলে এই ইমেইল উপেক্ষা করুন।']
    : ['Recent orders placed with this email:', list, '', `Track your order: ${origin}/track`, 'If you did not ask for this, ignore this email.']);
}
