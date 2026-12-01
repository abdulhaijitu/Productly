# Architecture: Productly (নতুন বিল্ড, Cloudflare)

Date: 2026-11-26 · ভিত্তি: `recon.md`, `features.csv`, ডিজাইন ক্যানভাস (হোম, প্রোডাক্ট, চেকআউট)

## ১. স্ট্যাক

| layer | পছন্দ | কেন |
| --- | --- | --- |
| হোস্টিং | Cloudflare Workers (static assets সহ) | আপনার সিদ্ধান্ত; ফ্রন্টএন্ড আর API এক জায়গায়, এক deploy |
| ফ্রন্টএন্ড | React + Vite + TypeScript | ডিজাইন সরাসরি কম্পোনেন্টে বসে; Lovable-এর কোডও React ছিল |
| স্টাইল | Tailwind, ডিজাইনের টোকেন (#C2410C, Anek Bangla, Hind Siliguri) | ডিজাইনের সাথে হুবহু মেলানো সহজ |
| API | Hono (Worker-এর ভেতরে) | Workers-এর জন্য হালকা রাউটার |
| ডাটাবেস | Cloudflare D1 (SQLite) | একটাই ডাটাবেস, Cloudflare-এর ভেতরে, এই আকারের দোকানের জন্য যথেষ্ট |
| ফাইল | Cloudflare R2 | প্রোডাক্টের ছবি, লোগো |
| অ্যাডমিন লগইন | Cloudflare Access (`/admin*` ও `/api/admin/*`) | পাসওয়ার্ড কোড লিখতে হয় না; ইমেইলে OTP; কে ঢুকবে তা Cloudflare ড্যাশবোর্ড থেকে ঠিক হয় |
| ক্রেতার লগইন | নেই (গেস্ট) | অর্ডার দেখা হয় অর্ডার নম্বর + ইমেইল/WhatsApp দিয়ে |
| পেমেন্ট | BD Pay (create + verify) | আপনার সিদ্ধান্ত |
| ইমেইল | Resend (বা সমমানের) | Worker থেকে এক API কলে পাঠানো যায়; এটা আলাদা অ্যাকাউন্ট লাগবে |
| WhatsApp | ধাপ ১: অ্যাডমিনে "WhatsApp-এ পাঠান" বাটন (wa.me লিংক, তৈরি মেসেজ সহ) | স্বয়ংক্রিয় পাঠাতে WhatsApp Business API লাগে; ওটা পরে |
| নির্ধারিত কাজ | Workers Cron Triggers | রিজার্ভেশন ছাড়া, pending পেমেন্ট আবার যাচাই |

একটা Worker, একটা ডাটাবেস, কোনো microservice নয়।

যাচাই করা বাকি: Cloudflare-এর ফ্রি প্ল্যানে D1, R2 ও Access-এর সীমা আপনার ব্যবহারে যথেষ্ট কি না। শুরুতে যথেষ্ট হওয়ার কথা, তবে deploy-এর সময় ড্যাশবোর্ডে মিলিয়ে নেব।

## ২. স্কিমা

`schema.sql` (১৩টা টেবিল, SQLite-এ চালিয়ে যাচাই করা)।

| টেবিল | কাজ |
| --- | --- |
| categories, products, product_plans | ক্যাটালগ; দাম থাকে প্ল্যানে |
| stock_keys | কী/অ্যাকাউন্ট স্টক: free → reserved → sold |
| orders, order_items | গেস্ট অর্ডার; আইটেমে নাম ও দামের snapshot |
| payment_events | প্রতিটা verify ফলাফলের লগ |
| coupons | কুপন |
| settings | লোগো, WhatsApp, হিরো লেখা, গেটওয়ে চালু/বন্ধ |
| pages | রিফান্ড, শর্তাবলী, গোপনীয়তা, FAQ |
| message_templates | ইমেইল/WhatsApp মেসেজ |
| admin_users, audit_log | রোল ও কে কী বদলাল |

**অনুমতি:** D1-এ row level security নেই, তাই নিয়ম থাকে API-তে, এক জায়গায়:
- পাবলিক রুট শুধু `is_active = 1` ডাটা আর `is_public = 1` সেটিংস পড়ে। `stock_keys.value` কখনো পাবলিক রুটে যায় না।
- `/api/admin/*` রুটে middleware Cloudflare Access-এর JWT যাচাই করে, তারপর `admin_users`-এ ইমেইল ও রোল মেলায়। staff শুধু অর্ডার ও ডেলিভারি; admin সব।
- অর্ডার ট্র্যাক: অর্ডার নম্বর আর ইমেইল বা WhatsApp দুটোই মিললে তবেই তথ্য।

**কঠিন নিয়মগুলো ডাটাবেসে:**
- এক transaction এক অর্ডারে: `orders.gateway_transaction_id` unique।
- একই কী দুইবার নয়: `unique (plan_id, value)`; বিক্রি হয় এক ধাপের UPDATE-এ (নিচে)।
- টাকা পয়সায় integer; BD Pay-তে পাঠানোর সময় ১০০ দিয়ে ভাগ।

## ৩. API

পাবলিক

| method path | কাজ | ইনপুট | আউটপুট | flow |
| --- | --- | --- | --- | --- |
| GET /api/site | পাবলিক সেটিংস + active ক্যাটাগরি | - | settings, categories | F01, F03 |
| GET /api/products | লিস্ট, ফিল্টার, সার্চ | category, q, sort, page | products + সর্বনিম্ন দাম | F03 |
| GET /api/products/:slug | ডিটেইল + প্ল্যান + স্টক আছে কি না | - | product, plans | F01 |
| GET /api/pages/:slug | নীতি/FAQ | - | page | - |
| POST /api/coupons/check | কুপন যাচাই | code, plan_id | discount | F01 |
| POST /api/orders | অর্ডার তৈরি, স্টক রিজার্ভ, BD Pay create | plan_id, email, whatsapp, name?, coupon? | order_no, payment_url | F01 |
| POST /api/payments/confirm | ফেরার পর যাচাই | transactionId | payment_status, order_no | F01 |
| POST /api/orders/track | অর্ডারের অবস্থা | order_no, email বা whatsapp | অবস্থা (কী ছাড়া) | F02 |

Webhook (ভেতরে আসে)

| method path | কাজ |
| --- | --- |
| POST /api/webhooks/bdpay | form-encoded; স্বাক্ষর নেই, তাই শুধু `transactionId` নিয়ে verify ডাকে; সবসময় 200 |

অ্যাডমিন (Cloudflare Access + রোল)

| method path | কাজ | রোল |
| --- | --- | --- |
| GET /api/admin/dashboard | আসল সংখ্যা: অর্ডার, আয়, pending, স্টক কম | staff |
| GET/POST/PATCH /api/admin/orders[/:id] | লিস্ট, ডিটেইল, নোট | staff |
| POST /api/admin/orders/:id/deliver | ডেলিভারি দেওয়া (manual payload বা কী) | staff |
| POST /api/admin/orders/:id/recheck | BD Pay আবার যাচাই | staff |
| POST /api/admin/orders/:id/refund | refunded চিহ্ন (টাকা ফেরত আপনি নিজে পাঠান) | admin |
| CRUD /api/admin/categories, /products, /plans | ক্যাটালগ | admin |
| GET/POST/DELETE /api/admin/plans/:id/keys | কী আপলোড (একসাথে অনেক), দেখা, মোছা | admin |
| CRUD /api/admin/coupons | কুপন | admin |
| GET/PUT /api/admin/settings | সাইট সেটিংস | admin |
| CRUD /api/admin/pages, /templates | নীতি, মেসেজ | admin |
| POST /api/admin/upload | ছবি R2-তে | admin |
| CRUD /api/admin/users | অ্যাডমিন/স্টাফ | admin |
| GET /api/admin/audit | অ্যাক্টিভিটি লগ | admin |

Cron

| সময় | কাজ |
| --- | --- |
| প্রতি ৫ মিনিট | মেয়াদ পেরোনো reserved কী আবার free; ওই অর্ডার unpaid থাকলে failed |
| প্রতি ১০ মিনিট | pending পেমেন্ট BD Pay-তে আবার যাচাই |

মোট: পাবলিক ৮, webhook ১, অ্যাডমিন প্রায় ৩০, cron ২।

## ৪. যে জায়গাগুলো কামড়ায়

- **পেমেন্ট নিশ্চিতকরণ:** একটাই ফাংশন `confirmPayment(transactionId, source)`, চারটা জায়গা থেকে ডাকা হয় (ফেরা, webhook, cron, অ্যাডমিন)। paid হয় শুধু যদি verify-এর status `COMPLETED`, amount অর্ডারের total-এর সমান, আর metadata-র order_id মেলে। URL-এর `status` বা webhook-এর ফিল্ডে ভরসা নেই।
- **Idempotency:** `update orders set payment_status='paid' ... where id=? and payment_status<>'paid'`; যে কল সারি বদলায় শুধু সে-ই ডেলিভারি চালায়। webhook দুইবার এলে দ্বিতীয়টা কিছু করে না।
- **স্টক রেস:** `update stock_keys set status='reserved', ... where id = (select id from stock_keys where plan_id=? and status='free' limit 1) and status='free' returning id`। সারি না ফিরলে "স্টক শেষ", অর্ডার তৈরি হয় না।
- **PENDING:** ডেলিভারি নয়, রিজার্ভেশন ধরে রাখা হয়, ক্রেতাকে আবার টাকা না পাঠাতে বলা হয়।
- **BD Pay ফি:** verify-এর amount ফি সহ না ফি ছাড়া আসে তা ডকে নেই। প্রথম লাইভ টেস্টে দেখে নিয়ম ঠিক হবে।
- **BD Pay IP whitelist:** বন্ধ রাখতে হবে; Worker-এর বাইরে যাওয়া IP স্থির নয়। Domain lock-এ `productlybd.com`।
- **Secret:** `BDPAY_API_KEY` আর ইমেইলের key Worker secret হিসেবে, আপনি নিজে বসাবেন (`wrangler secret put` বা ড্যাশবোর্ড)। কোডে বা D1-এ নয়।
- **সময়:** সব UTC-তে জমা, দেখানো Asia/Dhaka-তে।
- **অপব্যবহার:** `POST /api/orders` আর track-এ rate limit; নাহলে কেউ ভুয়া অর্ডারে স্টক আটকে রাখতে পারে।
- **ইমেইল পৌঁছানো:** productlybd.com-এ SPF/DKIM রেকর্ড লাগবে।
- **পুরোনো ডাটা:** Lovable/Supabase-এর প্রোডাক্ট ও অর্ডার আনতে হলে CSV export থেকে import স্ক্রিপ্ট। আসল paid অর্ডার মাত্র কয়েকটা ছিল, তাই প্রোডাক্ট নতুন করে তোলাই সহজ হতে পারে।
- **ডোমেইন বদল:** productlybd.com এখন Lovable-এ। নতুন সাইট আগে `*.workers.dev`-এ পরীক্ষা, তারপর DNS ঘোরানো।

## ৫. বিল্ড অর্ডার

1. **Vertical slice:** একটা প্রোডাক্ট → চেকআউট → BD Pay → paid → অ্যাডমিনে অর্ডার দেখা। স্ক্রিন S01, S03, S05; টেবিল products, product_plans, orders, order_items, payment_events, settings; রুট site, products/:slug, orders, payments/confirm, webhooks/bdpay। ছোট অঙ্কে লাইভ টেস্ট এখানেই।
2. **Must:** প্রোডাক্ট লিস্ট ও ফিল্টার (S02), অর্ডার ট্র্যাক (S06), নীতি ও FAQ পেজ (S07, S12-S14), অ্যাডমিন: ক্যাটালগ, অর্ডার, সেটিংস, ডেলিভারি নোটিফিকেশন, মোবাইল লেআউট।
3. **Should:** স্টক কী ও রিজার্ভেশন, কুপন, ড্যাশবোর্ড, অ্যাক্টিভিটি লগ, স্টাফ রোল।
4. **Could:** ডিজিটাল বান্ডেল, উইশলিস্ট, ডার্ক থিম, ক্রেতার অ্যাকাউন্ট।
5. DNS ঘোরানো ও Lovable বন্ধ।

বাদ (আপনার সিদ্ধান্ত): হোস্টিং/ডোমেইন/SaaS প্রোডাক্ট, বানানো সোশ্যাল প্রুফ।
