import type { Env, OrderRow } from './types';
import { paymentPaidEmail } from './email';
import { now, uuid } from './util';

type Source = 'return' | 'webhook' | 'cron' | 'manual';
export type PaymentState = 'paid' | 'pending' | 'failed' | 'unknown';

async function gateway(env: Env, path: string, body: unknown): Promise<any | null> {
  try {
    const res = await fetch(`${env.BDPAY_BASE_URL}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'API-KEY': env.BDPAY_API_KEY },
      body: JSON.stringify(body),
    });
    return await res.json(); // HTML (যেমন Cloudflare challenge) এলে এখানে ব্যর্থ হয়ে null
  } catch (e) {
    console.error('bdpay', path, e);
    return null;
  }
}

export async function createGatewayPayment(
  env: Env,
  a: { amount: number; origin: string; name: string; email: string; orderId: string; orderNo: string },
): Promise<{ ok: true; paymentUrl: string } | { ok: false; message: string }> {
  if (!env.BDPAY_API_KEY) return { ok: false, message: 'BDPAY_API_KEY secret নেই' };
  const data = await gateway(env, '/api/payment/create', {
    amount: a.amount,
    success_url: `${a.origin}/payment/success`,
    cancel_url: `${a.origin}/payment/cancel`,
    webhook_url: `${a.origin}/api/webhooks/bdpay`,
    cus_name: a.name,
    cus_email: a.email,
    metadata: { order_id: a.orderId, order_no: a.orderNo }, // অবশ্যই object, string নয়
  });
  if (data && data.status === 1 && typeof data.payment_url === 'string') return { ok: true, paymentUrl: data.payment_url };
  return { ok: false, message: String(data?.message ?? 'no response') };
}

/**
 * পেমেন্ট নিশ্চিত করার একমাত্র জায়গা। ফেরার পেজ, webhook, cron আর অ্যাডমিন সবাই এটাই ডাকে।
 * BD Pay-এর verify-ই সত্যের উৎস; URL বা webhook-এর কোনো ফিল্ডে ভরসা করা হয় না।
 * একই transaction যতবারই আসুক, অর্ডার একবারই paid হয়।
 */
export async function confirmPayment(env: Env, transactionId: string, source: Source): Promise<{ state: PaymentState; orderNo?: string }> {
  const data = await gateway(env, '/api/payment/verify', { transaction_id: transactionId });
  if (!data) return { state: 'unknown' };

  let orderId: string | null = null;
  try {
    const meta = typeof data.metadata === 'string' ? JSON.parse(data.metadata) : data.metadata;
    if (meta && typeof meta.order_id === 'string') orderId = meta.order_id;
  } catch { /* metadata নেই */ }

  const order = orderId ? await env.DB.prepare('select * from orders where id = ?').bind(orderId).first<OrderRow>() : null;
  const gatewayStatus = typeof data.status === 'string' ? data.status.toUpperCase() : String(data.status);

  await env.DB.prepare('insert into payment_events (id, order_id, source, transaction_id, gateway_status, raw) values (?, ?, ?, ?, ?, ?)')
    .bind(uuid(), order?.id ?? null, source, transactionId, gatewayStatus, JSON.stringify(data)).run();

  if (!order) return { state: 'unknown' };
  const result = (state: PaymentState) => ({ state, orderNo: order.order_no });

  if (order.payment_status === 'paid') return result('paid');
  if (order.payment_status === 'refunded') return result('failed');

  if (gatewayStatus === 'COMPLETED') {
    const paidPaisa = Math.round(parseFloat(String(data.amount)) * 100);
    if (!Number.isFinite(paidPaisa) || paidPaisa !== order.total) {
      // টাকার অঙ্ক না মিললে নিজে থেকে paid নয়: অ্যাডমিন দেখে সিদ্ধান্ত নেবে।
      await setPending(env, order.id, transactionId, `amount mismatch: gateway ${data.amount}, order ${order.total / 100}`);
      return result('pending');
    }
    let changed = 0;
    try {
      const res = await env.DB.prepare(
        `update orders set payment_status = 'paid', gateway_transaction_id = ?, payment_method = ?, paid_at = ?, updated_at = ?
         where id = ? and payment_status not in ('paid', 'refunded')`,
      ).bind(transactionId, typeof data.payment_method === 'string' ? data.payment_method : null, now(), now(), order.id).run();
      changed = res.meta.changes;
    } catch (e) {
      // unique (gateway_transaction_id): এই transaction আগেই অন্য অর্ডারে ব্যবহার হয়েছে
      console.error('transaction reuse', transactionId, e);
      return result('failed');
    }
    if (changed === 1) {
      // শুধু যে কল সারি বদলায় সে-ই পরের কাজগুলো করে, তাই এগুলো একবারই ঘটে
      await fulfil(env, order.id);
      if (order.coupon_id) await env.DB.prepare('update coupons set used_count = used_count + 1 where id = ?').bind(order.coupon_id).run();
      await paymentPaidEmail(env, order, env.SITE_URL || 'https://productlybd.com');
    }
    return result('paid');
  }

  if (gatewayStatus === 'PENDING') {
    await setPending(env, order.id, transactionId, null);
    return result('pending');
  }

  if (gatewayStatus === 'ERROR') {
    await env.DB.batch([
      env.DB.prepare("update orders set payment_status = 'failed', updated_at = ? where id = ? and payment_status in ('unpaid', 'pending')").bind(now(), order.id),
      env.DB.prepare(
        `update stock_keys set status = 'free', order_item_id = null, reserved_until = null
         where status = 'reserved' and order_item_id in (select id from order_items where order_id = ?)`,
      ).bind(order.id),
    ]);
    return result('failed');
  }

  return result(order.payment_status === 'pending' ? 'pending' : 'unknown');
}

async function setPending(env: Env, orderId: string, transactionId: string, note: string | null) {
  try {
    await env.DB.prepare(
      `update orders set payment_status = 'pending', gateway_transaction_id = ?, admin_note = coalesce(?, admin_note), updated_at = ?
       where id = ? and payment_status in ('unpaid', 'failed', 'pending')`,
    ).bind(transactionId, note, now(), orderId).run();
  } catch (e) {
    console.error('setPending', e);
  }
}

// paid হওয়ার পর: রিজার্ভ করা কী বিক্রি হিসেবে চিহ্নিত, আর কী-টা অর্ডার আইটেমে বসে (অ্যাডমিন সেখান থেকে পাঠায়)।
async function fulfil(env: Env, orderId: string) {
  const keys = await env.DB.prepare(
    `select k.id, k.value, k.order_item_id from stock_keys k
     where k.status = 'reserved' and k.order_item_id in (select id from order_items where order_id = ?)`,
  ).bind(orderId).all<{ id: string; value: string; order_item_id: string }>();
  if (!keys.results.length) return;
  const stmts = [];
  for (const k of keys.results) {
    stmts.push(env.DB.prepare("update stock_keys set status = 'sold', sold_at = ?, reserved_until = null where id = ?").bind(now(), k.id));
    stmts.push(env.DB.prepare('update order_items set delivered_payload = ? where id = ?').bind(k.value, k.order_item_id));
  }
  await env.DB.batch(stmts);
}

// Cron: মেয়াদ পেরোনো রিজার্ভেশন ছাড়ে। pending অর্ডারের কী ছাড়া হয় না (টাকা হয়তো এসে গেছে)।
export async function releaseExpiredReservations(env: Env) {
  const expired = await env.DB.prepare(
    `select k.id, o.id as order_id from stock_keys k
     join order_items i on i.id = k.order_item_id join orders o on o.id = i.order_id
     where k.status = 'reserved' and k.reserved_until < ? and o.payment_status = 'unpaid' limit 100`,
  ).bind(now()).all<{ id: string; order_id: string }>();
  for (const r of expired.results) {
    await env.DB.batch([
      env.DB.prepare("update stock_keys set status = 'free', order_item_id = null, reserved_until = null where id = ? and status = 'reserved'").bind(r.id),
      env.DB.prepare("update orders set payment_status = 'failed', admin_note = 'reservation expired', updated_at = ? where id = ? and payment_status = 'unpaid'").bind(now(), r.order_id),
    ]);
  }
}

// Cron: pending পেমেন্ট আবার যাচাই (webhook না এলেও অর্ডার আটকে থাকবে না)।
export async function recheckPending(env: Env) {
  const rows = await env.DB.prepare(
    "select gateway_transaction_id as txn from orders where payment_status = 'pending' and gateway_transaction_id is not null order by updated_at limit 20",
  ).all<{ txn: string }>();
  for (const r of rows.results) await confirmPayment(env, r.txn, 'cron');
}
