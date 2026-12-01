-- Productly: প্রথম migration (Cloudflare D1 / SQLite)
-- নিয়ম: id = text (uuid, কোডে crypto.randomUUID()), সময় = ISO-8601 UTC text,
-- টাকা = integer পয়সা (৳1 = 100) + currency, boolean = integer 0/1।
-- D1-এ row level security নেই: অনুমতি যাচাই হয় API-র data layer-এ (architecture.md দেখুন)।

PRAGMA foreign_keys = ON;

create table categories (
  id text primary key,
  name text not null,
  slug text not null unique,
  icon text,
  sort_order integer not null default 0,
  is_active integer not null default 1 check (is_active in (0,1)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_categories_active on categories (is_active, sort_order);

create table products (
  id text primary key,
  category_id text not null references categories(id) on delete restrict,
  name text not null,
  slug text not null unique,
  summary text,
  description text,
  features text not null default '[]',          -- JSON array of strings
  image_key text,                               -- R2 object key
  license_type text not null default 'unspecified'
    check (license_type in ('official','shared','own_email','unspecified')),
  delivery_note text,
  stock_mode text not null default 'manual'
    check (stock_mode in ('unlimited','manual','keys')),
  manual_in_stock integer not null default 1 check (manual_in_stock in (0,1)),
  is_featured integer not null default 0 check (is_featured in (0,1)),
  is_active integer not null default 0 check (is_active in (0,1)),
  sort_order integer not null default 0,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_products_category on products (category_id, is_active, sort_order);
create index idx_products_featured on products (is_featured, is_active, sort_order);

create table product_plans (
  id text primary key,
  product_id text not null references products(id) on delete cascade,
  label text not null,                          -- "১ মাস", "১ বছর"
  price integer not null check (price > 0),     -- পয়সা
  compare_price integer check (compare_price is null or compare_price > price),
  currency text not null default 'BDT',
  sort_order integer not null default 0,
  is_active integer not null default 1 check (is_active in (0,1)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_plans_product on product_plans (product_id, is_active, sort_order);

create table coupons (
  id text primary key,
  code text not null unique collate nocase,
  kind text not null check (kind in ('percent','fixed')),
  amount integer not null check (amount > 0),   -- percent: 1-100, fixed: পয়সা
  min_order integer not null default 0,
  max_uses integer,
  used_count integer not null default 0,
  expires_at text,
  is_active integer not null default 1 check (is_active in (0,1)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  check (kind <> 'percent' or amount <= 100)
);

create table orders (
  id text primary key,
  order_no text not null unique,                -- PRD-XXXXXXXX
  email text not null,
  whatsapp text not null,
  customer_name text,
  subtotal integer not null check (subtotal >= 0),
  discount integer not null default 0 check (discount >= 0),
  total integer not null check (total > 0),
  currency text not null default 'BDT',
  coupon_id text references coupons(id) on delete set null,
  payment_status text not null default 'unpaid'
    check (payment_status in ('unpaid','pending','paid','failed','refunded')),
  delivery_status text not null default 'waiting'
    check (delivery_status in ('waiting','delivered','cancelled')),
  payment_gateway text not null default 'bdpay',
  gateway_transaction_id text unique,           -- এক transaction এক অর্ডারেই
  payment_method text,
  payment_fee integer,
  paid_at text,
  delivered_at text,
  admin_note text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_orders_status on orders (payment_status, delivery_status, created_at);
create index idx_orders_email on orders (email);
create index idx_orders_whatsapp on orders (whatsapp);
create index idx_orders_created on orders (created_at);

create table order_items (
  id text primary key,
  order_id text not null references orders(id) on delete cascade,
  product_id text not null references products(id) on delete restrict,
  plan_id text not null references product_plans(id) on delete restrict,
  product_name text not null,                   -- অর্ডারের সময়কার snapshot
  plan_label text not null,
  unit_price integer not null check (unit_price > 0),
  quantity integer not null default 1 check (quantity > 0),
  delivered_payload text,                       -- manual ডেলিভারির তথ্য
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_items_order on order_items (order_id);
create index idx_items_product on order_items (product_id);

create table stock_keys (
  id text primary key,
  plan_id text not null references product_plans(id) on delete cascade,
  value text not null,                          -- কী / অ্যাকাউন্ট তথ্য
  status text not null default 'free'
    check (status in ('free','reserved','sold')),
  order_item_id text references order_items(id) on delete set null,
  reserved_until text,
  sold_at text,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (plan_id, value)                       -- একই কী দুইবার আপলোড নয়
);
create index idx_keys_pick on stock_keys (plan_id, status);
create index idx_keys_expiry on stock_keys (status, reserved_until);
create index idx_keys_item on stock_keys (order_item_id);

create table payment_events (
  id text primary key,
  order_id text references orders(id) on delete cascade,
  source text not null check (source in ('return','webhook','cron','manual')),
  transaction_id text,
  gateway_status text,
  raw text not null,                            -- verify-এর পুরো উত্তর (JSON)
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_events_order on payment_events (order_id, created_at);
create index idx_events_txn on payment_events (transaction_id);

create table settings (
  key text primary key,                         -- site.whatsapp, hero.title, payment.bdpay_enabled ...
  value text not null,                          -- JSON
  is_public integer not null default 0 check (is_public in (0,1)),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table pages (
  id text primary key,
  slug text not null unique,                    -- refund-policy, terms, privacy, faq
  title text not null,
  body text not null,                           -- Markdown
  is_active integer not null default 1 check (is_active in (0,1)),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table message_templates (
  id text primary key,
  event text not null check (event in ('order_created','payment_paid','payment_pending','order_delivered','order_refunded')),
  channel text not null check (channel in ('email','whatsapp')),
  subject text,
  body text not null,
  is_active integer not null default 1 check (is_active in (0,1)),
  updated_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  unique (event, channel)
);

create table admin_users (
  id text primary key,
  email text not null unique collate nocase,
  name text,
  role text not null default 'staff' check (role in ('admin','staff')),
  is_active integer not null default 1 check (is_active in (0,1)),
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

create table audit_log (
  id text primary key,
  admin_email text not null,
  action text not null,                         -- product.update, order.deliver, settings.update ...
  entity text not null,
  entity_id text,
  detail text,                                  -- JSON: আগে / পরে
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_audit_created on audit_log (created_at);
create index idx_audit_entity on audit_log (entity, entity_id);

-- শুরুর ডাটা
insert into settings (key, value, is_public) values
  ('site.name', '"Productly"', 1),
  ('site.whatsapp', '"8801777656517"', 1),
  ('site.logo_key', '"brand/logo.png"', 1),
  ('hero.title', '"AI টুলস, সফটওয়্যার ও সাবস্ক্রিপশন, এক জায়গায়"', 1),
  ('payment.bdpay_enabled', 'true', 1),
  ('stock.reserve_minutes', '30', 0);

insert into categories (id, name, slug, sort_order) values
  ('cat-ai', 'AI টুলস', 'ai-tools', 1),
  ('cat-sub', 'সাবস্ক্রিপশন', 'subscriptions', 2),
  ('cat-soft', 'সফটওয়্যার ও অ্যাপ', 'software-apps', 3),
  ('cat-gfx', 'গ্রাফিক্স ও টেমপ্লেট', 'graphics-templates', 4),
  ('cat-course', 'কোর্স ও ই-বুক', 'courses-ebooks', 5),
  ('cat-av', 'অডিও ও ভিডিও', 'audio-video', 6);
