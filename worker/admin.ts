import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { deliveredEmail } from './email';
import { confirmPayment } from './payments';
import type { AdminUser, Env, OrderRow } from './types';
import { allow, normalizeEmail, normalizeWhatsapp, now, uuid } from './util';

type Ctx = Context<{ Bindings: Env; Variables: { admin: AdminUser } }>;
export const admin = new Hono<{ Bindings: Env; Variables: { admin: AdminUser } }>();

const COOKIE = 'pl_admin';
const SESSION_DAYS = 7;
const MIN_PASSWORD = 10;

// ---------- সহায়ক ----------

const hex = (buf: ArrayBuffer | Uint8Array) =>
  [...(buf instanceof Uint8Array ? buf : new Uint8Array(buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
const unhex = (s: string) => new Uint8Array((s.match(/.{2}/g) ?? []).map((h) => parseInt(h, 16)));
const sha256 = async (s: string) => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));

async function hashPassword(password: string, saltHex: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unhex(saltHex), iterations: 100_000 }, key, 256);
  return hex(bits);
}

function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

async function startSession(c: Ctx, adminId: string) {
  const token = randomToken();
  const expires = new Date(Date.now() + SESSION_DAYS * 86_400_000);
  await c.env.DB.prepare('insert into admin_sessions (id, token_hash, admin_id, expires_at) values (?, ?, ?, ?)')
    .bind(uuid(), await sha256(token), adminId, expires.toISOString()).run();
  setCookie(c, COOKIE, token, { httpOnly: true, secure: true, sameSite: 'Strict', path: '/', expires });
}

async function audit(c: Ctx, action: string, entity: string, entityId: string | null, detail?: unknown) {
  await c.env.DB.prepare('insert into audit_log (id, admin_email, action, entity, entity_id, detail) values (?, ?, ?, ?, ?, ?)')
    .bind(uuid(), c.get('admin').email, action, entity, entityId, detail === undefined ? null : JSON.stringify(detail)).run();
}

const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const flag = (v: unknown) => (v === true || v === 1 ? 1 : 0);
const slugify = (v: unknown) => str(v, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const taka = (v: unknown) => { const n = Math.round(Number(v) * 100); return Number.isFinite(n) && n > 0 ? n : null; };
const body = (c: Ctx) => c.req.json<Record<string, unknown>>().catch(() => ({} as Record<string, unknown>));

// অন্য সাইট থেকে আসা অনুরোধ আটকায় (cookie SameSite=Strict-এর ওপর বাড়তি স্তর)
admin.use('*', async (c, next) => {
  if (c.req.method !== 'GET') {
    const origin = c.req.header('Origin');
    if (!origin || new URL(origin).host !== new URL(c.req.url).host) return c.json({ error: 'forbidden' }, 403);
  }
  await next();
});

// ---------- লগইন ----------

admin.post('/setup', async (c) => {
  const b = await body(c);
  const token = str(b.token, 100);
  const password = typeof b.password === 'string' ? b.password : '';
  if (password.length < MIN_PASSWORD || password.length > 200) return c.json({ error: 'weak_password' }, 400);
  // লিংক একবারই কাজ করে: used_at শর্তটা UPDATE-এই, তাই দুইজন একসাথে চাপলেও একজনই পারে।
  const row = await c.env.DB.prepare(
    'update admin_setup_tokens set used_at = ? where token_hash = ? and used_at is null and expires_at > ? returning admin_id',
  ).bind(now(), await sha256(token), now()).first<{ admin_id: string }>();
  if (!row) return c.json({ error: 'invalid_token' }, 400);
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  await c.env.DB.batch([
    c.env.DB.prepare('update admin_users set password_hash = ?, password_salt = ?, failed_attempts = 0, locked_until = null where id = ?')
      .bind(await hashPassword(password, salt), salt, row.admin_id),
    c.env.DB.prepare('delete from admin_sessions where admin_id = ?').bind(row.admin_id),
  ]);
  await startSession(c, row.admin_id);
  return c.json({ ok: true });
});

admin.post('/login', async (c) => {
  if (!(await allow(c.env.DB, c.req.raw, 'admin-login', 20, 600))) return c.json({ error: 'locked' }, 429);
  const b = await body(c);
  const email = normalizeEmail(b.email);
  const password = typeof b.password === 'string' ? b.password : '';
  const fail = () => c.json({ error: 'invalid_login' }, 401); // ইমেইল আছে কি নেই তা ফাঁস হয় না
  if (!email || !password) return fail();
  const u = await c.env.DB.prepare(
    'select id, password_hash, password_salt, failed_attempts, locked_until from admin_users where email = ? and is_active = 1',
  ).bind(email).first<{ id: string; password_hash: string | null; password_salt: string | null; failed_attempts: number; locked_until: string | null }>();
  if (!u || !u.password_hash || !u.password_salt) {
    await hashPassword(password, '00'.repeat(16)); // সময়ের পার্থক্য কমাতে
    return fail();
  }
  if (u.locked_until && u.locked_until > now()) return c.json({ error: 'locked' }, 429);
  if (!safeEqual(await hashPassword(password, u.password_salt), u.password_hash)) {
    const attempts = u.failed_attempts + 1;
    const lock = attempts >= 5 ? new Date(Date.now() + 15 * 60_000).toISOString() : null; // ৫ বার ভুলে ১৫ মিনিট বন্ধ
    await c.env.DB.prepare('update admin_users set failed_attempts = ?, locked_until = ? where id = ?')
      .bind(lock ? 0 : attempts, lock, u.id).run();
    return fail();
  }
  await c.env.DB.prepare('update admin_users set failed_attempts = 0, locked_until = null where id = ?').bind(u.id).run();
  await startSession(c, u.id);
  return c.json({ ok: true });
});

admin.post('/logout', async (c) => {
  const token = getCookie(c, COOKIE);
  if (token) await c.env.DB.prepare('delete from admin_sessions where token_hash = ?').bind(await sha256(token)).run();
  deleteCookie(c, COOKIE, { path: '/' });
  return c.json({ ok: true });
});

// এর নিচের সব রুটে লগইন লাগে
admin.use('*', async (c, next) => {
  const token = getCookie(c, COOKIE);
  if (!token) return c.json({ error: 'unauthorized' }, 401);
  const a = await c.env.DB.prepare(
    `select u.id, u.email, u.name, u.role from admin_sessions s join admin_users u on u.id = s.admin_id
     where s.token_hash = ? and s.expires_at > ? and u.is_active = 1`,
  ).bind(await sha256(token), now()).first<AdminUser>();
  if (!a) return c.json({ error: 'unauthorized' }, 401);
  c.set('admin', a);
  await next();
});

// staff শুধু অর্ডার দেখে ও ডেলিভারি দেয়; বাকি সব admin-এর
admin.use('*', async (c, next) => {
  const path = new URL(c.req.url).pathname.replace('/api/admin', '');
  const staffOk = path === '/me' || path === '/dashboard' || path.startsWith('/orders');
  if (c.get('admin').role !== 'admin' && !staffOk) return c.json({ error: 'forbidden' }, 403);
  await next();
});

admin.get('/me', (c) => c.json({ admin: c.get('admin') }));

// ---------- ড্যাশবোর্ড ----------

admin.get('/dashboard', async (c) => {
  // বাংলাদেশ সময়ের আজকের শুরু, UTC-তে
  const dhaka = new Date(Date.now() + 6 * 3_600_000);
  const dayStart = new Date(Date.UTC(dhaka.getUTCFullYear(), dhaka.getUTCMonth(), dhaka.getUTCDate()) - 6 * 3_600_000).toISOString();
  const [stats, lowStock] = await Promise.all([
    c.env.DB.prepare(
      `select
         (select count(*) from orders where payment_status = 'paid') as paid_orders,
         (select coalesce(sum(total), 0) from orders where payment_status = 'paid') as revenue,
         (select count(*) from orders where payment_status = 'paid' and paid_at >= ?1) as paid_today,
         (select coalesce(sum(total), 0) from orders where payment_status = 'paid' and paid_at >= ?1) as revenue_today,
         (select count(*) from orders where payment_status = 'pending') as pending,
         (select count(*) from orders where payment_status = 'paid' and delivery_status = 'waiting') as to_deliver,
         (select count(*) from products where is_active = 1) as active_products`,
    ).bind(dayStart).first(),
    c.env.DB.prepare(
      `select p.name, pl.label, (select count(*) from stock_keys k where k.plan_id = pl.id and k.status = 'free') as free
       from product_plans pl join products p on p.id = pl.product_id
       where p.stock_mode = 'keys' and p.is_active = 1 and pl.is_active = 1 and free <= 3 order by free limit 20`,
    ).all(),
  ]);
  return c.json({ stats, low_stock: lowStock.results });
});

// ---------- অর্ডার ----------

admin.get('/orders', async (c) => {
  const status = c.req.query('status');
  const q = c.req.query('q')?.trim();
  const where: string[] = [];
  const args: unknown[] = [];
  if (status === 'to_deliver') where.push("payment_status = 'paid' and delivery_status = 'waiting'");
  else if (status) { where.push('payment_status = ?'); args.push(status); }
  if (q) { where.push('(order_no like ?1 or email like ?1 or whatsapp like ?1)'.replaceAll('?1', '?')); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const rows = await c.env.DB.prepare(
    `select id, order_no, email, whatsapp, customer_name, total, payment_status, delivery_status, payment_method, created_at
     from orders ${where.length ? 'where ' + where.join(' and ') : ''} order by created_at desc limit 200`,
  ).bind(...args).all();
  return c.json({ orders: rows.results });
});

admin.get('/orders/:id', async (c) => {
  const id = c.req.param('id');
  const order = await c.env.DB.prepare('select * from orders where id = ?').bind(id).first();
  if (!order) return c.json({ error: 'not_found' }, 404);
  const [items, events] = await Promise.all([
    c.env.DB.prepare('select id, product_name, plan_label, unit_price, quantity, delivered_payload from order_items where order_id = ?').bind(id).all(),
    c.env.DB.prepare('select source, transaction_id, gateway_status, created_at from payment_events where order_id = ? order by created_at desc limit 30').bind(id).all(),
  ]);
  return c.json({ order, items: items.results, events: events.results });
});

admin.post('/orders/:id/recheck', async (c) => {
  const o = await c.env.DB.prepare('select id, gateway_transaction_id from orders where id = ?').bind(c.req.param('id')).first<OrderRow>();
  if (!o) return c.json({ error: 'not_found' }, 404);
  if (!o.gateway_transaction_id) return c.json({ error: 'no_transaction' }, 409);
  const r = await confirmPayment(c.env, o.gateway_transaction_id, 'manual');
  await audit(c, 'order.recheck', 'order', o.id, { state: r.state });
  return c.json({ state: r.state });
});

admin.post('/orders/:id/deliver', async (c) => {
  const id = c.req.param('id');
  const b = await body(c);
  const payload = str(b.payload, 4000);
  // টাকা না পেলে ডেলিভারি নয়: শর্তটা SQL-এই।
  const res = await c.env.DB.prepare(
    "update orders set delivery_status = 'delivered', delivered_at = ?, updated_at = ? where id = ? and payment_status = 'paid' and delivery_status = 'waiting'",
  ).bind(now(), now(), id).run();
  if (res.meta.changes !== 1) return c.json({ error: 'not_deliverable' }, 409);
  if (payload) await c.env.DB.prepare('update order_items set delivered_payload = ? where order_id = ?').bind(payload, id).run();
  await audit(c, 'order.deliver', 'order', id);
  const o = await c.env.DB.prepare('select order_no, email, total, lang from orders where id = ?').bind(id).first<{ order_no: string; email: string; total: number; lang: string }>();
  const items = await c.env.DB.prepare('select delivered_payload from order_items where order_id = ?').bind(id).all<{ delivered_payload: string | null }>();
  if (o) c.executionCtx.waitUntil(deliveredEmail(c.env, o, items.results.map((i) => i.delivered_payload).filter(Boolean).join('\n')));
  return c.json({ ok: true });
});

// শুধু অবস্থা চিহ্নিত করে; টাকা ফেরত আপনি নিজে পাঠান।
admin.post('/orders/:id/refund', async (c) => {
  if (c.get('admin').role !== 'admin') return c.json({ error: 'forbidden' }, 403);
  const id = c.req.param('id');
  const res = await c.env.DB.prepare(
    "update orders set payment_status = 'refunded', delivery_status = 'cancelled', updated_at = ? where id = ? and payment_status = 'paid'",
  ).bind(now(), id).run();
  if (res.meta.changes !== 1) return c.json({ error: 'not_refundable' }, 409);
  await audit(c, 'order.refund', 'order', id);
  return c.json({ ok: true });
});

// অর্ডার সম্পাদনা ও মোছা শুধু admin রোলের (সুপার অ্যাডমিন); staff পারে না।
// এখানে শুধু ক্রেতার তথ্য বদলায়। টাকার অঙ্ক ও পেমেন্টের অবস্থা বদলায় না: সেটা confirmPayment-এর কাজ।
admin.patch('/orders/:id', async (c) => {
  if (c.get('admin').role !== 'admin') return c.json({ error: 'forbidden' }, 403);
  const id = c.req.param('id');
  const b = await body(c);
  const email = normalizeEmail(b.email);
  if (!email) return c.json({ error: 'invalid_email' }, 400);
  const whatsapp = normalizeWhatsapp(b.whatsapp);
  if (!whatsapp) return c.json({ error: 'invalid_whatsapp' }, 400);
  const res = await c.env.DB.prepare('update orders set email = ?, whatsapp = ?, customer_name = ?, updated_at = ? where id = ?')
    .bind(email, whatsapp, str(b.customer_name, 80) || null, now(), id).run();
  if (res.meta.changes !== 1) return c.json({ error: 'not_found' }, 404);
  await audit(c, 'order.update', 'order', id, { email, whatsapp });
  return c.json({ ok: true });
});

admin.delete('/orders/:id', async (c) => {
  if (c.get('admin').role !== 'admin') return c.json({ error: 'forbidden' }, 403);
  const id = c.req.param('id');
  const o = await c.env.DB.prepare('select order_no, email, total, payment_status, delivery_status from orders where id = ?').bind(id).first();
  if (!o) return c.json({ error: 'not_found' }, 404);
  await c.env.DB.batch([
    // এই অর্ডারের জন্য ধরে রাখা কী আবার বিক্রির জন্য ছাড়ে; বিক্রি হওয়া কী বিক্রি হিসেবেই থাকে
    c.env.DB.prepare(
      "update stock_keys set status = 'free', reserved_until = null, order_item_id = null where status = 'reserved' and order_item_id in (select id from order_items where order_id = ?)",
    ).bind(id),
    c.env.DB.prepare('delete from orders where id = ?').bind(id), // আইটেম ও পেমেন্টের ইতিহাস cascade-এ মোছে
  ]);
  await audit(c, 'order.delete', 'order', id, o); // কী মোছা হলো তা লগে থেকে যায়
  return c.json({ ok: true });
});

admin.post('/orders/:id/note', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('update orders set admin_note = ?, updated_at = ? where id = ?').bind(str((await body(c)).note, 1000) || null, now(), id).run();
  return c.json({ ok: true });
});

// ---------- ক্যাটাগরি ----------

admin.get('/categories', async (c) => {
  const rows = await c.env.DB.prepare(
    'select c.*, (select count(*) from products p where p.category_id = c.id) as product_count from categories c order by sort_order, name',
  ).all();
  return c.json({ categories: rows.results });
});

admin.post('/categories', async (c) => {
  const b = await body(c);
  const name = str(b.name, 60);
  const slug = slugify(b.slug) || `cat-${uuid().slice(0, 8)}`;
  if (!name) return c.json({ error: 'name_required' }, 400);
  const id = uuid();
  try {
    await c.env.DB.prepare('insert into categories (id, name, name_en, slug, sort_order, is_active) values (?, ?, ?, ?, ?, ?)')
      .bind(id, name, str(b.name_en, 60) || null, slug, Number(b.sort_order) || 0, b.is_active === undefined ? 1 : flag(b.is_active)).run();
  } catch { return c.json({ error: 'slug_taken' }, 409); }
  await audit(c, 'category.create', 'category', id, { name });
  return c.json({ id });
});

admin.patch('/categories/:id', async (c) => {
  const id = c.req.param('id');
  const b = await body(c);
  const name = str(b.name, 60);
  if (!name) return c.json({ error: 'name_required' }, 400);
  const slug = slugify(b.slug); // খালি থাকলে আগের slug-ই থাকে
  try {
    const res = await c.env.DB.prepare('update categories set name = ?, name_en = ?, slug = coalesce(?, slug), sort_order = ?, is_active = ?, updated_at = ? where id = ?')
      .bind(name, str(b.name_en, 60) || null, slug || null, Number(b.sort_order) || 0, flag(b.is_active), now(), id).run();
    if (res.meta.changes !== 1) return c.json({ error: 'not_found' }, 404);
  } catch { return c.json({ error: 'slug_taken' }, 409); }
  await audit(c, 'category.update', 'category', id, { name, is_active: flag(b.is_active) });
  return c.json({ ok: true });
});

admin.delete('/categories/:id', async (c) => {
  const id = c.req.param('id');
  const used = await c.env.DB.prepare('select count(*) as n from products where category_id = ?').bind(id).first<{ n: number }>();
  if (used && used.n > 0) return c.json({ error: 'in_use' }, 409);
  await c.env.DB.prepare('delete from categories where id = ?').bind(id).run();
  await audit(c, 'category.delete', 'category', id);
  return c.json({ ok: true });
});

// ---------- প্রোডাক্ট, প্ল্যান, কী ----------

const LICENSES = ['official', 'shared', 'own_email', 'unspecified'];
const STOCK_MODES = ['unlimited', 'manual', 'keys'];

function productFields(b: Record<string, unknown>) {
  const list = (v: unknown) => (Array.isArray(v) ? v.map((f) => str(f, 200)).filter(Boolean).slice(0, 20) : []);
  const features = list(b.features);
  const image = str(b.image_key, 500);
  return {
    name: str(b.name, 120),
    category_id: str(b.category_id, 60),
    summary: str(b.summary, 300) || null,
    description: str(b.description, 5000) || null,
    features: JSON.stringify(features),
    // বাইরের https ছবি, অথবা এই সাইটে আপলোড করা ছবি
    image_key: /^https:\/\//.test(image) || /^\/api\/img\/[a-f0-9-]{36}$/.test(image) ? image : null,
    summary_en: str(b.summary_en, 300) || null,
    description_en: str(b.description_en, 5000) || null,
    features_en: JSON.stringify(list(b.features_en)),
    delivery_note_en: str(b.delivery_note_en, 200) || null,
    license_type: LICENSES.includes(String(b.license_type)) ? String(b.license_type) : 'unspecified',
    delivery_note: str(b.delivery_note, 200) || null,
    stock_mode: STOCK_MODES.includes(String(b.stock_mode)) ? String(b.stock_mode) : 'manual',
    manual_in_stock: b.manual_in_stock === undefined ? 1 : flag(b.manual_in_stock),
    is_featured: flag(b.is_featured),
    is_active: flag(b.is_active),
    sort_order: Number(b.sort_order) || 0,
  };
}

admin.get('/products', async (c) => {
  const rows = await c.env.DB.prepare(
    `select p.id, p.name, p.slug, p.summary, p.image_key, p.license_type, p.updated_at, p.is_active, p.is_featured, p.stock_mode, p.manual_in_stock, c.name as category_name,
            (select count(*) from product_plans pl where pl.product_id = p.id and pl.is_active = 1) as plan_count,
            (select min(price) from product_plans pl where pl.product_id = p.id and pl.is_active = 1) as min_price,
            (select max(price) from product_plans pl where pl.product_id = p.id and pl.is_active = 1) as max_price,
            (select count(*) from stock_keys k join product_plans pl on pl.id = k.plan_id where pl.product_id = p.id and k.status = 'free') as free_keys
     from products p join categories c on c.id = p.category_id order by p.created_at desc`,
  ).all();
  return c.json({ products: rows.results });
});

admin.get('/products/:id', async (c) => {
  const id = c.req.param('id');
  const p = await c.env.DB.prepare('select * from products where id = ?').bind(id).first<Record<string, any>>();
  if (!p) return c.json({ error: 'not_found' }, 404);
  const plans = await c.env.DB.prepare(
    `select pl.*, (select count(*) from stock_keys k where k.plan_id = pl.id and k.status = 'free') as free_keys,
            (select count(*) from stock_keys k where k.plan_id = pl.id and k.status = 'sold') as sold_keys
     from product_plans pl where pl.product_id = ? order by pl.sort_order, pl.price`,
  ).bind(id).all();
  try { p.features = JSON.parse(p.features); } catch { p.features = []; }
  try { p.features_en = JSON.parse(p.features_en); } catch { p.features_en = []; }
  return c.json({ product: p, plans: plans.results });
});

admin.post('/products', async (c) => {
  const b = await body(c);
  const f = productFields(b);
  if (!f.name) return c.json({ error: 'name_required' }, 400);
  if (!(await c.env.DB.prepare('select 1 from categories where id = ?').bind(f.category_id).first())) return c.json({ error: 'category_required' }, 400);
  const id = uuid();
  // slug না দিলে নাম থেকে তৈরি হয়। নিজে বানানো slug আগে থেকে থাকলে শেষে -2, -3… বসে;
  // হাতে লেখা slug মিলে গেলে নিচে slug_taken ফেরত যায়।
  const typed = slugify(b.slug);
  const base = typed || slugify(f.name) || `p-${id.slice(0, 8)}`;
  let slug = base;
  if (!typed) {
    const rows = await c.env.DB.prepare("select slug from products where slug = ?1 or slug like ?1 || '-%'").bind(base).all<{ slug: string }>();
    const taken = new Set(rows.results.map((r) => r.slug));
    for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
  }
  try {
    await c.env.DB.prepare(
      `insert into products (id, category_id, name, slug, summary, description, features, image_key, license_type, delivery_note,
                             stock_mode, manual_in_stock, is_featured, is_active, sort_order, summary_en, description_en, features_en, delivery_note_en)
       values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, f.category_id, f.name, slug, f.summary, f.description, f.features, f.image_key, f.license_type, f.delivery_note,
      f.stock_mode, f.manual_in_stock, f.is_featured, f.is_active, f.sort_order, f.summary_en, f.description_en, f.features_en, f.delivery_note_en).run();
  } catch { return c.json({ error: 'slug_taken' }, 409); }
  await audit(c, 'product.create', 'product', id, { name: f.name, slug });
  return c.json({ id, slug });
});

admin.patch('/products/:id', async (c) => {
  const id = c.req.param('id');
  const f = productFields(await body(c));
  if (!f.name) return c.json({ error: 'name_required' }, 400);
  if (!(await c.env.DB.prepare('select 1 from categories where id = ?').bind(f.category_id).first())) return c.json({ error: 'category_required' }, 400);
  await c.env.DB.prepare(
    `update products set category_id = ?, name = ?, summary = ?, description = ?, features = ?, image_key = ?, license_type = ?,
            delivery_note = ?, stock_mode = ?, manual_in_stock = ?, is_featured = ?, is_active = ?, sort_order = ?,
            summary_en = ?, description_en = ?, features_en = ?, delivery_note_en = ?, updated_at = ? where id = ?`,
  ).bind(f.category_id, f.name, f.summary, f.description, f.features, f.image_key, f.license_type, f.delivery_note,
    f.stock_mode, f.manual_in_stock, f.is_featured, f.is_active, f.sort_order,
    f.summary_en, f.description_en, f.features_en, f.delivery_note_en, now(), id).run();
  await audit(c, 'product.update', 'product', id, { name: f.name, is_active: f.is_active });
  return c.json({ ok: true });
});

admin.delete('/products/:id', async (c) => {
  const id = c.req.param('id');
  const used = await c.env.DB.prepare('select count(*) as n from order_items where product_id = ?').bind(id).first<{ n: number }>();
  if (used && used.n > 0) return c.json({ error: 'has_orders' }, 409); // অর্ডার থাকলে মোছা নয়, বন্ধ করুন
  await c.env.DB.prepare('delete from products where id = ?').bind(id).run();
  await audit(c, 'product.delete', 'product', id);
  return c.json({ ok: true });
});

function planFields(b: Record<string, unknown>) {
  const price = taka(b.price);
  const compare = b.compare_price === '' || b.compare_price == null ? null : taka(b.compare_price);
  return { label: str(b.label, 40), label_en: str(b.label_en, 40) || null, price, compare: compare && price && compare > price ? compare : null, sort_order: Number(b.sort_order) || 0, is_active: b.is_active === undefined ? 1 : flag(b.is_active) };
}

admin.post('/products/:id/plans', async (c) => {
  const productId = c.req.param('id');
  const f = planFields(await body(c));
  if (!f.label || !f.price) return c.json({ error: 'plan_invalid' }, 400);
  const id = uuid();
  await c.env.DB.prepare('insert into product_plans (id, product_id, label, label_en, price, compare_price, sort_order, is_active) values (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, productId, f.label, f.label_en, f.price, f.compare, f.sort_order, f.is_active).run();
  await audit(c, 'plan.create', 'plan', id, { label: f.label, price: f.price });
  return c.json({ id });
});

admin.patch('/plans/:id', async (c) => {
  const id = c.req.param('id');
  const f = planFields(await body(c));
  if (!f.label || !f.price) return c.json({ error: 'plan_invalid' }, 400);
  await c.env.DB.prepare('update product_plans set label = ?, label_en = ?, price = ?, compare_price = ?, sort_order = ?, is_active = ?, updated_at = ? where id = ?')
    .bind(f.label, f.label_en, f.price, f.compare, f.sort_order, f.is_active, now(), id).run();
  await audit(c, 'plan.update', 'plan', id, { label: f.label, price: f.price, is_active: f.is_active });
  return c.json({ ok: true });
});

admin.delete('/plans/:id', async (c) => {
  const id = c.req.param('id');
  const used = await c.env.DB.prepare('select count(*) as n from order_items where plan_id = ?').bind(id).first<{ n: number }>();
  if (used && used.n > 0) return c.json({ error: 'has_orders' }, 409);
  await c.env.DB.prepare('delete from product_plans where id = ?').bind(id).run();
  await audit(c, 'plan.delete', 'plan', id);
  return c.json({ ok: true });
});

admin.get('/plans/:id/keys', async (c) => {
  const rows = await c.env.DB.prepare('select id, value, status, sold_at, created_at from stock_keys where plan_id = ? order by status, created_at desc limit 500')
    .bind(c.req.param('id')).all();
  return c.json({ keys: rows.results });
});

admin.post('/plans/:id/keys', async (c) => {
  const planId = c.req.param('id');
  const b = await body(c);
  const values = [...new Set(String(b.values ?? '').split('\n').map((v) => v.trim()).filter(Boolean))].slice(0, 500);
  if (!values.length) return c.json({ error: 'empty' }, 400);
  if (!(await c.env.DB.prepare('select 1 from product_plans where id = ?').bind(planId).first())) return c.json({ error: 'not_found' }, 404);
  const res = await c.env.DB.batch(values.map((v) =>
    c.env.DB.prepare('insert or ignore into stock_keys (id, plan_id, value) values (?, ?, ?)').bind(uuid(), planId, v.slice(0, 1000))));
  const added = res.reduce((n, r) => n + (r.meta.changes ?? 0), 0);
  await audit(c, 'keys.add', 'plan', planId, { added });
  return c.json({ added, skipped: values.length - added });
});

admin.delete('/keys/:id', async (c) => {
  const res = await c.env.DB.prepare("delete from stock_keys where id = ? and status = 'free'").bind(c.req.param('id')).run();
  if (res.meta.changes !== 1) return c.json({ error: 'not_free' }, 409); // রিজার্ভ বা বিক্রি হওয়া কী মোছা যায় না
  await audit(c, 'keys.delete', 'key', c.req.param('id'));
  return c.json({ ok: true });
});

// ---------- সেটিংস ----------

// key → [public?, যাচাই]
const SETTINGS: Record<string, [number, (v: unknown) => unknown]> = {
  'site.name': [1, (v) => str(v, 60) || 'Productly'],
  'site.whatsapp': [1, (v) => { const d = str(v, 20).replace(/[^\d]/g, ''); return /^8801[3-9]\d{8}$/.test(d) ? d : /^01[3-9]\d{8}$/.test(d) ? `88${d}` : undefined; }],
  'hero.title': [1, (v) => str(v, 120) || undefined],
  'hero.subtitle': [1, (v) => str(v, 200)],
  'hero.title_en': [1, (v) => str(v, 120) || undefined],
  'hero.subtitle_en': [1, (v) => str(v, 200)],
  'payment.bdpay_enabled': [1, (v) => v === true],
  'stock.reserve_minutes': [0, (v) => { const n = Math.round(Number(v)); return n >= 5 && n <= 1440 ? n : undefined; }],
};

admin.get('/settings', async (c) => {
  const rows = await c.env.DB.prepare('select key, value from settings').all<{ key: string; value: string }>();
  const out: Record<string, unknown> = {};
  for (const r of rows.results) { try { out[r.key] = JSON.parse(r.value); } catch { out[r.key] = r.value; } }
  return c.json({ settings: out });
});

admin.put('/settings', async (c) => {
  const b = await body(c);
  const stmts = [];
  const changed: Record<string, unknown> = {};
  for (const [key, [isPublic, clean]] of Object.entries(SETTINGS)) {
    if (!(key in b)) continue;
    const value = clean(b[key]);
    if (value === undefined) return c.json({ error: 'invalid_setting', key }, 400);
    changed[key] = value;
    stmts.push(c.env.DB.prepare(
      'insert into settings (key, value, is_public, updated_at) values (?, ?, ?, ?) on conflict(key) do update set value = excluded.value, updated_at = excluded.updated_at',
    ).bind(key, JSON.stringify(value), isPublic, now()));
  }
  if (stmts.length) { await c.env.DB.batch(stmts); await audit(c, 'settings.update', 'settings', null, changed); }
  return c.json({ ok: true });
});

// ---------- নীতি ও FAQ পেজ ----------

admin.get('/pages', async (c) => {
  const rows = await c.env.DB.prepare('select slug, title, title_en, body, body_en, is_active, updated_at from pages order by title').all();
  return c.json({ pages: rows.results });
});

admin.put('/pages/:slug', async (c) => {
  const slug = c.req.param('slug');
  const b = await body(c);
  const title = str(b.title, 120);
  if (!title) return c.json({ error: 'name_required' }, 400);
  const text = typeof b.body === 'string' ? b.body.slice(0, 30_000) : '';
  const textEn = typeof b.body_en === 'string' ? b.body_en.slice(0, 30_000) : '';
  const res = await c.env.DB.prepare('update pages set title = ?, title_en = ?, body = ?, body_en = ?, is_active = ?, updated_at = ? where slug = ?')
    .bind(title, str(b.title_en, 120) || null, text, textEn, flag(b.is_active), now(), slug).run();
  if (res.meta.changes !== 1) return c.json({ error: 'not_found' }, 404);
  await audit(c, 'page.update', 'page', slug, { is_active: flag(b.is_active) });
  return c.json({ ok: true });
});

// ---------- অ্যাক্টিভিটি লগ ----------

admin.get('/audit', async (c) => {
  const rows = await c.env.DB.prepare('select admin_email, action, entity, entity_id, detail, created_at from audit_log order by created_at desc limit 200').all();
  return c.json({ log: rows.results });
});

// ---------- ছবি আপলোড ----------

const IMAGE_TYPES = ['image/webp', 'image/jpeg', 'image/png'];

admin.post('/upload', async (c) => {
  const b = await body(c);
  const type = String(b.content_type ?? '');
  const b64 = typeof b.data === 'string' ? b.data : '';
  if (!IMAGE_TYPES.includes(type) || !b64) return c.json({ error: 'bad_image' }, 400);
  let bytes: Uint8Array;
  try { bytes = Uint8Array.from(atob(b64), (ch) => ch.charCodeAt(0)); } catch { return c.json({ error: 'bad_image' }, 400); }
  if (bytes.length === 0 || bytes.length > 700_000) return c.json({ error: 'image_too_large' }, 413);
  const id = uuid();
  await c.env.DB.prepare('insert into images (id, content_type, data) values (?, ?, ?)').bind(id, type, bytes).run();
  await audit(c, 'image.upload', 'image', id, { bytes: bytes.length });
  return c.json({ url: `/api/img/${id}` });
});

// ---------- কুপন ----------

function couponFields(b: Record<string, unknown>) {
  const kind = b.kind === 'fixed' ? 'fixed' : 'percent';
  const amount = kind === 'percent' ? Math.round(Number(b.amount)) : taka(b.amount);
  const expires = str(b.expires_at, 10);
  return {
    code: str(b.code, 40).toUpperCase().replace(/[^A-Z0-9_-]/g, ''),
    kind,
    amount: amount && amount > 0 && (kind === 'fixed' || amount <= 100) ? amount : null,
    min_order: b.min_order ? taka(b.min_order) ?? 0 : 0,
    max_uses: b.max_uses === '' || b.max_uses == null ? null : Math.max(1, Math.round(Number(b.max_uses)) || 1),
    // দিনের শেষ পর্যন্ত চলে (বাংলাদেশ সময়)
    expires_at: /^\d{4}-\d{2}-\d{2}$/.test(expires) ? new Date(`${expires}T23:59:59+06:00`).toISOString() : null,
    is_active: b.is_active === undefined ? 1 : flag(b.is_active),
  };
}

admin.get('/coupons', async (c) => {
  const rows = await c.env.DB.prepare('select * from coupons order by created_at desc').all();
  return c.json({ coupons: rows.results });
});

admin.post('/coupons', async (c) => {
  const f = couponFields(await body(c));
  if (!f.code || !f.amount) return c.json({ error: 'coupon_invalid' }, 400);
  const id = uuid();
  try {
    await c.env.DB.prepare('insert into coupons (id, code, kind, amount, min_order, max_uses, expires_at, is_active) values (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, f.code, f.kind, f.amount, f.min_order, f.max_uses, f.expires_at, f.is_active).run();
  } catch { return c.json({ error: 'slug_taken' }, 409); }
  await audit(c, 'coupon.create', 'coupon', id, { code: f.code });
  return c.json({ id });
});

admin.patch('/coupons/:id', async (c) => {
  const id = c.req.param('id');
  const b = await body(c);
  await c.env.DB.prepare('update coupons set is_active = ?, updated_at = ? where id = ?').bind(flag(b.is_active), now(), id).run();
  await audit(c, 'coupon.update', 'coupon', id, { is_active: flag(b.is_active) });
  return c.json({ ok: true });
});

admin.delete('/coupons/:id', async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('delete from coupons where id = ?').bind(id).run(); // অর্ডারে coupon_id নিজে থেকে null হয়
  await audit(c, 'coupon.delete', 'coupon', id);
  return c.json({ ok: true });
});

// ---------- অ্যাডমিন ও স্টাফ ----------

/** এককালীন সেটআপ লিংকের টোকেন বানায়; ডাটাবেসে শুধু হ্যাশ থাকে। লিংকটা একবারই দেখানো হয়। */
async function newSetupToken(env: Env, adminId: string): Promise<string> {
  const token = randomToken();
  await env.DB.batch([
    env.DB.prepare('delete from admin_setup_tokens where admin_id = ?').bind(adminId),
    env.DB.prepare('insert into admin_setup_tokens (token_hash, admin_id, expires_at) values (?, ?, ?)')
      .bind(await sha256(token), adminId, new Date(Date.now() + 86_400_000).toISOString()),
  ]);
  return token;
}

admin.get('/users', async (c) => {
  const rows = await c.env.DB.prepare('select id, email, name, role, is_active, password_hash is not null as has_password, created_at from admin_users order by created_at').all();
  return c.json({ users: rows.results, me: c.get('admin').id });
});

admin.post('/users', async (c) => {
  const b = await body(c);
  const email = normalizeEmail(b.email);
  if (!email) return c.json({ error: 'invalid_email' }, 400);
  const id = uuid();
  try {
    await c.env.DB.prepare('insert into admin_users (id, email, name, role) values (?, ?, ?, ?)')
      .bind(id, email, str(b.name, 80) || null, b.role === 'admin' ? 'admin' : 'staff').run();
  } catch { return c.json({ error: 'slug_taken' }, 409); }
  await audit(c, 'user.create', 'admin_user', id, { email, role: b.role === 'admin' ? 'admin' : 'staff' });
  return c.json({ id, setup_token: await newSetupToken(c.env, id) });
});

admin.post('/users/:id/setup-link', async (c) => {
  const id = c.req.param('id');
  if (!(await c.env.DB.prepare('select 1 from admin_users where id = ?').bind(id).first())) return c.json({ error: 'not_found' }, 404);
  await audit(c, 'user.setup_link', 'admin_user', id);
  return c.json({ setup_token: await newSetupToken(c.env, id) });
});

admin.patch('/users/:id', async (c) => {
  const id = c.req.param('id');
  const b = await body(c);
  // নিজেকে বন্ধ করা বা নিজের রোল নামানো যায় না, যাতে অ্যাডমিন ছাড়া সাইট না হয়ে যায়
  if (id === c.get('admin').id) return c.json({ error: 'cannot_change_self' }, 409);
  const role = b.role === 'admin' ? 'admin' : 'staff';
  const active = flag(b.is_active);
  const stmts = [c.env.DB.prepare('update admin_users set role = ?, is_active = ? where id = ?').bind(role, active, id)];
  if (!active) stmts.push(c.env.DB.prepare('delete from admin_sessions where admin_id = ?').bind(id)); // বন্ধ করলে সাথে সাথে লগআউট
  await c.env.DB.batch(stmts);
  await audit(c, 'user.update', 'admin_user', id, { role, is_active: active });
  return c.json({ ok: true });
});
