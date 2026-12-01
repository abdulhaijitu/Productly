-- অ্যাডমিন লগইন: পাসওয়ার্ড (PBKDF2), সেশন, এককালীন সেটআপ লিংক। সাথে নীতি-পেজের শুরুর সারি।

alter table admin_users add column password_hash text;
alter table admin_users add column password_salt text;
alter table admin_users add column failed_attempts integer not null default 0;
alter table admin_users add column locked_until text;

create table admin_sessions (
  id text primary key,
  token_hash text not null unique,
  admin_id text not null references admin_users(id) on delete cascade,
  expires_at text not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
create index idx_sessions_admin on admin_sessions (admin_id);
create index idx_sessions_expiry on admin_sessions (expires_at);

create table admin_setup_tokens (
  token_hash text primary key,
  admin_id text not null references admin_users(id) on delete cascade,
  expires_at text not null,
  used_at text
);

insert or ignore into settings (key, value, is_public) values
  ('hero.subtitle', '"সহজ পেমেন্ট, WhatsApp ও ইমেইলে ডেলিভারি। অ্যাকাউন্ট খোলা লাগবে না।"', 1);

insert or ignore into pages (id, slug, title, body, is_active) values
  ('page-refund', 'refund-policy', 'রিফান্ড নীতি', '', 0),
  ('page-terms', 'terms', 'শর্তাবলী', '', 0),
  ('page-privacy', 'privacy', 'গোপনীয়তা নীতি', '', 0),
  ('page-faq', 'faq', 'সাধারণ প্রশ্ন', '', 0);
