import { Hono } from 'hono';
import { admin } from './admin';
import { emailEnabled, orderCreatedEmail, orderReminderEmail } from './email';
import { confirmPayment, createGatewayPayment, releaseExpiredReservations, recheckPending } from './payments';
import type { Env, OrderRow } from './types';
import { allow, normalizeEmail, normalizeWhatsapp, now, orderNo, uuid } from './util';

const app = new Hono<{ Bindings: Env }>();

app.onError((err, c) => {
  console.error(err);
  return c.json({ error: 'server_error' }, 500);
});

const tooMany = { error: 'rate_limited' } as const;

// ---------- পুরোনো সাইটের ঠিকানা → নতুন ঠিকানা (Google ও পুরোনো লিংকের জন্য) ----------

const REDIRECTS: Record<string, string> = {
  '/products': '/', '/bundles': '/', '/login': '/', '/signup': '/', '/dashboard': '/track', '/checkout': '/', '/contact': '/',
  '/track-order': '/track', '/faq': '/page/faq', '/refund-policy': '/page/refund-policy', '/terms': '/page/terms', '/privacy': '/page/privacy',
};
for (const [from, to] of Object.entries(REDIRECTS)) app.get(from, (c) => c.redirect(to, 301));
app.get('/products/*', (c) => c.redirect('/', 301));

app.get('/sitemap.xml', async (c) => {
  const origin = c.env.SITE_URL || new URL(c.req.url).origin;
  const [products, pages] = await Promise.all([
    c.env.DB.prepare(
      `select p.slug, p.updated_at from products p join categories c on c.id = p.category_id
       where p.is_active = 1 and c.is_active = 1 and exists (select 1 from product_plans pl where pl.product_id = p.id and pl.is_active = 1)`,
    ).all<{ slug: string; updated_at: string }>(),
    c.env.DB.prepare("select slug, updated_at from pages where is_active = 1 and (body <> '' or body_en <> '')").all<{ slug: string; updated_at: string }>(),
  ]);
  const url = (path: string, mod?: string) => `<url><loc>${origin}${path}</loc>${mod ? `<lastmod>${mod.slice(0, 10)}</lastmod>` : ''}</url>`;
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${[
    url('/'), url('/track'),
    ...products.results.map((p) => url(`/p/${encodeURIComponent(p.slug)}`, p.updated_at)),
    ...pages.results.map((p) => url(`/page/${encodeURIComponent(p.slug)}`, p.updated_at)),
  ].join('\n')}\n</urlset>`;
  return c.body(xml, 200, { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' });
});

// ---------- পাবলিক ----------

app.get('/api/site', async (c) => {
  const [settings, categories] = await Promise.all([
    c.env.DB.prepare('select key, value from settings where is_public = 1').all<{ key: string; value: string }>(),
    c.env.DB.prepare('select id, name, name_en, slug, icon from categories where is_active = 1 order by sort_order').all(),
  ]);
  const out: Record<string, unknown> = {};
  for (const s of settings.results) {
    try { out[s.key] = JSON.parse(s.value); } catch { out[s.key] = s.value; }
  }
  return c.json({ settings: out, categories: categories.results, email_enabled: emailEnabled(c.env) });
});

app.get('/api/products', async (c) => {
  const category = c.req.query('category');
  const q = c.req.query('q')?.trim();
  const where = ['p.is_active = 1', 'c.is_active = 1'];
  const args: unknown[] = [];
  if (category) { where.push('c.slug = ?'); args.push(category); }
  if (q) { where.push('p.name like ?'); args.push(`%${q}%`); }
  const rows = await c.env.DB.prepare(
    `select p.id, p.name, p.slug, p.image_key, p.is_featured, c.name as category_name, c.name_en as category_name_en, c.slug as category_slug,
            (select min(price) from product_plans pl where pl.product_id = p.id and pl.is_active = 1) as min_price,
            (select label from product_plans pl where pl.product_id = p.id and pl.is_active = 1 order by price limit 1) as min_label,
            (select label_en from product_plans pl where pl.product_id = p.id and pl.is_active = 1 order by price limit 1) as min_label_en
     from products p join categories c on c.id = p.category_id
     where ${where.join(' and ')}
     order by p.is_featured desc, p.sort_order, p.created_at desc limit 60`,
  ).bind(...args).all();
  return c.json({ products: rows.results.filter((r) => r.min_price != null) });
});

const parseList = (v: unknown): string[] => { try { const a = JSON.parse(String(v)); return Array.isArray(a) ? a : []; } catch { return []; } };

app.get('/api/products/:slug', async (c) => {
  const p = await c.env.DB.prepare(
    `select p.*, c.name as category_name, c.name_en as category_name_en, c.slug as category_slug
     from products p join categories c on c.id = p.category_id
     where p.slug = ? and p.is_active = 1 and c.is_active = 1`,
  ).bind(c.req.param('slug')).first<Record<string, any>>();
  if (!p) return c.json({ error: 'not_found' }, 404);
  const plans = await c.env.DB.prepare(
    `select pl.id, pl.label, pl.label_en, pl.price, pl.compare_price, pl.currency,
            (select count(*) from stock_keys k where k.plan_id = pl.id and k.status = 'free') as free_keys
     from product_plans pl where pl.product_id = ? and pl.is_active = 1 order by pl.sort_order, pl.price`,
  ).bind(p.id).all<Record<string, any>>();
  const inStock = (pl: Record<string, any>) =>
    p.stock_mode === 'unlimited' ? true : p.stock_mode === 'manual' ? p.manual_in_stock === 1 : pl.free_keys > 0;
  return c.json({
    product: {
      id: p.id, name: p.name, slug: p.slug, image_key: p.image_key, license_type: p.license_type,
      summary: p.summary, summary_en: p.summary_en, description: p.description, description_en: p.description_en,
      features: parseList(p.features), features_en: parseList(p.features_en),
      delivery_note: p.delivery_note, delivery_note_en: p.delivery_note_en,
      category_name: p.category_name, category_name_en: p.category_name_en, category_slug: p.category_slug,
    },
    plans: plans.results.map((pl) => ({
      id: pl.id, label: pl.label, label_en: pl.label_en, price: pl.price, compare_price: pl.compare_price, currency: pl.currency, in_stock: inStock(pl),
    })),
  });
});

// আপলোড করা ছবি (অ্যাডমিন থেকে); ঠিকানায় id থাকে বলে লম্বা সময় ক্যাশ করা যায়
app.get('/api/img/:id', async (c) => {
  const row = await c.env.DB.prepare('select content_type, data from images where id = ?').bind(c.req.param('id')).first<{ content_type: string; data: ArrayBuffer | number[] }>();
  if (!row) return c.json({ error: 'not_found' }, 404);
  const bytes = row.data instanceof ArrayBuffer ? new Uint8Array(row.data) : new Uint8Array(row.data);
  return c.body(bytes, 200, { 'Content-Type': row.content_type, 'Cache-Control': 'public, max-age=31536000, immutable', 'X-Content-Type-Options': 'nosniff' });
});

interface CouponRow { id: string; kind: 'percent' | 'fixed'; amount: number; min_order: number; max_uses: number | null; used_count: number; expires_at: string | null }

/** কুপন ঠিক থাকলে ছাড়ের অঙ্ক (পয়সা) ফেরত দেয়, নাহলে null। মোট কখনো ৳1-এর নিচে নামে না। */
async function couponDiscount(env: Env, code: unknown, subtotal: number): Promise<{ id: string; discount: number } | null> {
  const c = typeof code === 'string' ? code.trim() : '';
  if (!c || c.length > 40) return null;
  const row = await env.DB.prepare('select id, kind, amount, min_order, max_uses, used_count, expires_at from coupons where code = ? and is_active = 1')
    .bind(c).first<CouponRow>();
  if (!row) return null;
  if (row.expires_at && row.expires_at < now()) return null;
  if (row.max_uses != null && row.used_count >= row.max_uses) return null;
  if (subtotal < row.min_order) return null;
  const raw = row.kind === 'percent' ? Math.floor((subtotal * row.amount) / 100) : row.amount;
  const discount = Math.max(0, Math.min(raw, subtotal - 100));
  return discount > 0 ? { id: row.id, discount } : null;
}

app.post('/api/coupons/check', async (c) => {
  if (!(await allow(c.env.DB, c.req.raw, 'coupon', 30, 600))) return c.json(tooMany, 429);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const plan = await c.env.DB.prepare('select price from product_plans where id = ? and is_active = 1').bind(String(body?.plan_id ?? '')).first<{ price: number }>();
  if (!plan) return c.json({ error: 'plan_not_found' }, 404);
  const r = await couponDiscount(c.env, body?.code, plan.price);
  if (!r) return c.json({ error: 'invalid_coupon' }, 404);
  return c.json({ discount: r.discount, total: plan.price - r.discount });
});

app.post('/api/orders', async (c) => {
  // এক IP থেকে পরপর ভুয়া অর্ডার দিয়ে স্টক আটকে রাখা ঠেকায়
  if (!(await allow(c.env.DB, c.req.raw, 'order', 10, 600))) return c.json(tooMany, 429);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  if (!body) return c.json({ error: 'bad_request' }, 400);
  const email = normalizeEmail(body.email);
  const whatsapp = normalizeWhatsapp(body.whatsapp);
  const name = typeof body.name === 'string' ? body.name.trim().slice(0, 80) : '';
  const lang = body.lang === 'bn' ? 'bn' : 'en';
  if (!email) return c.json({ error: 'invalid_email' }, 400);
  if (!whatsapp) return c.json({ error: 'invalid_whatsapp' }, 400);

  const enabled = await c.env.DB.prepare("select value from settings where key = 'payment.bdpay_enabled'").first<{ value: string }>();
  if (enabled && enabled.value !== 'true') return c.json({ error: 'payments_disabled' }, 503);

  const plan = await c.env.DB.prepare(
    `select pl.id, pl.label, pl.price, pl.currency, p.id as product_id, p.name as product_name, p.stock_mode, p.manual_in_stock
     from product_plans pl join products p on p.id = pl.product_id join categories c on c.id = p.category_id
     where pl.id = ? and pl.is_active = 1 and p.is_active = 1 and c.is_active = 1`,
  ).bind(String(body.plan_id ?? '')).first<Record<string, any>>();
  if (!plan) return c.json({ error: 'plan_not_found' }, 404);
  if (plan.stock_mode === 'manual' && plan.manual_in_stock !== 1) return c.json({ error: 'out_of_stock' }, 409);

  // দাম ও ছাড় সার্ভারেই হিসাব হয়; ব্রাউজারের পাঠানো অঙ্কে ভরসা নেই।
  let coupon: { id: string; discount: number } | null = null;
  if (typeof body.coupon === 'string' && body.coupon.trim()) {
    coupon = await couponDiscount(c.env, body.coupon, plan.price);
    if (!coupon) return c.json({ error: 'invalid_coupon' }, 400);
  }
  const total = plan.price - (coupon?.discount ?? 0);

  // কী-স্টক হলে এক ধাপে একটা কী রিজার্ভ: দুই ক্রেতা একই কী পাবে না।
  let keyId: string | null = null;
  if (plan.stock_mode === 'keys') {
    const mins = await c.env.DB.prepare("select value from settings where key = 'stock.reserve_minutes'").first<{ value: string }>();
    const until = new Date(Date.now() + (Number(mins?.value) || 30) * 60_000).toISOString();
    const k = await c.env.DB.prepare(
      `update stock_keys set status = 'reserved', reserved_until = ?
       where id = (select id from stock_keys where plan_id = ? and status = 'free' limit 1) and status = 'free'
       returning id`,
    ).bind(until, plan.id).first<{ id: string }>();
    if (!k) return c.json({ error: 'out_of_stock' }, 409);
    keyId = k.id;
  }

  const orderId = uuid();
  const itemId = uuid();
  const no = orderNo();
  const stmts = [
    c.env.DB.prepare(
      `insert into orders (id, order_no, email, whatsapp, customer_name, subtotal, discount, total, currency, coupon_id, lang)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(orderId, no, email, whatsapp, name || null, plan.price, coupon?.discount ?? 0, total, plan.currency, coupon?.id ?? null, lang),
    c.env.DB.prepare(
      `insert into order_items (id, order_id, product_id, plan_id, product_name, plan_label, unit_price)
       values (?, ?, ?, ?, ?, ?, ?)`,
    ).bind(itemId, orderId, plan.product_id, plan.id, plan.product_name, plan.label, plan.price),
  ];
  if (keyId) stmts.push(c.env.DB.prepare('update stock_keys set order_item_id = ? where id = ?').bind(itemId, keyId));
  await c.env.DB.batch(stmts);

  const origin = c.env.SITE_URL || new URL(c.req.url).origin;
  const pay = await createGatewayPayment(c.env, {
    amount: total / 100, origin, name: name || 'Customer', email, orderId, orderNo: no,
  });
  if (!pay.ok) {
    await c.env.DB.batch([
      c.env.DB.prepare("update orders set payment_status = 'failed', admin_note = ?, updated_at = ? where id = ?")
        .bind(`gateway create failed: ${pay.message}`, now(), orderId),
      c.env.DB.prepare("update stock_keys set status = 'free', order_item_id = null, reserved_until = null where order_item_id = ? and status = 'reserved'")
        .bind(itemId),
    ]);
    return c.json({ error: 'gateway_error' }, 502);
  }
  // ইমেইল উত্তর আটকে রাখে না
  c.executionCtx.waitUntil(orderCreatedEmail(c.env, { order_no: no, email, total, lang }, `${plan.product_name} (${plan.label})`, origin));
  return c.json({ order_no: no, payment_url: pay.paymentUrl });
});

app.post('/api/payments/confirm', async (c) => {
  if (!(await allow(c.env.DB, c.req.raw, 'confirm', 60, 600))) return c.json(tooMany, 429);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const txn = typeof body?.transactionId === 'string' ? body.transactionId.trim() : '';
  if (!txn || txn.length > 100) return c.json({ error: 'bad_request' }, 400);
  const r = await confirmPayment(c.env, txn, 'return');
  return c.json({ state: r.state, order_no: r.orderNo ?? null });
});

// BD Pay-এর webhook স্বাক্ষরিত নয়। তাই এর ফিল্ডে ভরসা নেই: শুধু transactionId নিয়ে নিজে verify ডাকি।
app.post('/api/webhooks/bdpay', async (c) => {
  try {
    const form = await c.req.parseBody();
    const txn = typeof form.transactionId === 'string' ? form.transactionId.trim() : '';
    if (txn && txn.length <= 100) await confirmPayment(c.env, txn, 'webhook');
  } catch (e) {
    console.error('webhook', e);
  }
  return c.text('ok', 200);
});

app.post('/api/orders/track', async (c) => {
  if (!(await allow(c.env.DB, c.req.raw, 'track', 30, 600))) return c.json(tooMany, 429);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const no = typeof body?.order_no === 'string' ? body.order_no.trim().toUpperCase() : '';
  const contact = typeof body?.contact === 'string' ? body.contact : '';
  const email = normalizeEmail(contact);
  const wa = normalizeWhatsapp(contact);
  if (!no || (!email && !wa)) return c.json({ error: 'bad_request' }, 400);
  const o = await c.env.DB.prepare('select * from orders where order_no = ?').bind(no).first<OrderRow>();
  // নম্বর আর যোগাযোগ দুটোই না মিললে একই উত্তর, যাতে অর্ডার নম্বর আন্দাজ করা না যায়।
  if (!o || !((email && o.email === email) || (wa && o.whatsapp === wa))) return c.json({ error: 'not_found' }, 404);
  const items = await c.env.DB.prepare('select product_name, plan_label, unit_price, quantity from order_items where order_id = ?').bind(o.id).all();
  return c.json({
    order: {
      order_no: o.order_no, total: o.total, currency: o.currency, payment_status: o.payment_status,
      delivery_status: o.delivery_status, created_at: o.created_at, paid_at: o.paid_at, delivered_at: o.delivered_at,
    },
    items: items.results,
  });
});

// অর্ডার নম্বর ভুলে গেলে: নম্বরগুলো অর্ডারের ইমেইলেই পাঠানো হয়, পেজে দেখানো হয় না।
// তাই অন্যের ইমেইল জানলেও কেউ তার অর্ডার দেখতে পারে না। উত্তর সবসময় একই।
app.post('/api/orders/remind', async (c) => {
  if (!emailEnabled(c.env)) return c.json({ error: 'not_available' }, 503);
  if (!(await allow(c.env.DB, c.req.raw, 'remind', 5, 3600))) return c.json(tooMany, 429);
  const body = await c.req.json<Record<string, unknown>>().catch(() => null);
  const email = normalizeEmail(body?.email);
  if (!email) return c.json({ error: 'invalid_email' }, 400);
  const rows = await c.env.DB.prepare('select order_no, created_at from orders where email = ? order by created_at desc limit 10')
    .bind(email).all<{ order_no: string; created_at: string }>();
  if (rows.results.length) {
    const origin = c.env.SITE_URL || new URL(c.req.url).origin;
    c.executionCtx.waitUntil(orderReminderEmail(c.env, email, rows.results, body?.lang === 'bn' ? 'bn' : 'en', origin));
  }
  return c.json({ ok: true });
});

app.route('/api/admin', admin);

app.get('/api/pages', async (c) => {
  const rows = await c.env.DB.prepare("select slug, title, title_en from pages where is_active = 1 and (body <> '' or body_en <> '') order by title").all();
  return c.json({ pages: rows.results });
});

app.get('/api/pages/:slug', async (c) => {
  const p = await c.env.DB.prepare('select slug, title, title_en, body, body_en, updated_at from pages where slug = ? and is_active = 1').bind(c.req.param('slug')).first();
  return p ? c.json({ page: p }) : c.json({ error: 'not_found' }, 404);
});

app.all('/api/*', (c) => c.json({ error: 'not_found' }, 404));

// বাকি সব ঠিকানা: সাইটের ফাইল (SPA)
app.all('*', (c) => c.env.ASSETS.fetch(c.req.raw));

export default {
  fetch: app.fetch,
  async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext) {
    ctx.waitUntil((async () => {
      await releaseExpiredReservations(env);
      await recheckPending(env);
      // পুরোনো rate-limit সারি আর মেয়াদ পেরোনো সেশন পরিষ্কার
      await env.DB.batch([
        env.DB.prepare('delete from rate_limits where window_start < ?').bind(Math.floor(Date.now() / 1000) - 7200),
        env.DB.prepare('delete from admin_sessions where expires_at < ?').bind(now()),
      ]);
    })());
  },
} satisfies ExportedHandler<Env>;
