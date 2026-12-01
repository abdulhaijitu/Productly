-- প্রোডাক্ট, প্ল্যান ও নীতি পেজের ইংরেজি ঘর; অর্ডারের ভাষা; rate limit; আপলোড করা ছবি।
alter table products add column summary_en text;
alter table products add column description_en text;
alter table products add column features_en text not null default '[]';
alter table products add column delivery_note_en text;
alter table product_plans add column label_en text;
alter table pages add column title_en text;
alter table pages add column body_en text not null default '';
alter table orders add column lang text not null default 'en';

create table rate_limits (
  key text primary key,            -- "<কাজ>:<IP>"
  count integer not null,
  window_start integer not null    -- unix সেকেন্ড
);

create table images (
  id text primary key,
  content_type text not null,
  data blob not null,
  created_at text not null default (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
