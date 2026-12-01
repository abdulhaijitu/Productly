# Productly

বাংলাদেশের ডিজিটাল প্রোডাক্ট শপ। Cloudflare Workers-এ চলে: React ফ্রন্টএন্ড, Hono API, D1 ডাটাবেস, BD Pay পেমেন্ট।

এটা প্রথম ধাপ (vertical slice): প্রোডাক্ট → গেস্ট চেকআউট → BD Pay → অর্ডার ট্র্যাক → অ্যাডমিনে অর্ডার লিস্ট।
পুরো প্ল্যান: [docs/architecture.md](docs/architecture.md)।

## যা আছে

| অংশ | কোথায় |
| --- | --- |
| দোকান: হোম, প্রোডাক্ট, গেস্ট চেকআউট, পেমেন্ট ফলাফল, অর্ডার ট্র্যাক, নীতি পেজ | `src/pages/` |
| অ্যাডমিন প্যানেল (`/admin`): ড্যাশবোর্ড, অর্ডার, প্রোডাক্ট ও প্ল্যান, কী-স্টক, ছবি আপলোড, ক্যাটাগরি, কুপন, সেটিংস, নীতি ও FAQ, অ্যাডমিন ও স্টাফ, অ্যাক্টিভিটি লগ | `src/admin/` |
| পাবলিক API ও cron | `worker/index.ts` |
| অ্যাডমিন API ও লগইন | `worker/admin.ts` |
| পেমেন্ট নিশ্চিতকরণ (একমাত্র জায়গা) | `worker/payments.ts` → `confirmPayment` |
| ডাটাবেস | `migrations/` |

## অ্যাডমিন লগইন

- ইমেইল ও পাসওয়ার্ড। পাসওয়ার্ড PBKDF2 দিয়ে হ্যাশ হয়ে থাকে; সেশন ৭ দিনের, HttpOnly cookie-তে।
- ৫ বার ভুল পাসওয়ার্ডে অ্যাকাউন্ট ১৫ মিনিট বন্ধ থাকে।
- নতুন অ্যাডমিন বা পাসওয়ার্ড ভুলে গেলে: `admin_setup_tokens` টেবিলে একটা এককালীন টোকেনের SHA-256 হ্যাশ ঢোকান, তারপর `/admin/setup?token=<টোকেন>` খুলে পাসওয়ার্ড ঠিক করুন।
- রোল: `admin` সব পারে; `staff` শুধু অর্ডার দেখে ও ডেলিভারি দেয়।

## ইমেইল চালু করা (ঐচ্ছিক)

অর্ডার, পেমেন্ট ও ডেলিভারির ইমেইল আর "অর্ডার নম্বর ভুলে গেছি" সুবিধা তখনই চালু হয় যখন দুটো জিনিস থাকে:

1. `wrangler.jsonc`-এর `EMAIL_FROM`-এ প্রেরকের ঠিকানা, যেমন `Productly <orders@productlybd.com>`।
2. `RESEND_API_KEY` নামে Runtime Secret (Resend-এর API key; ডোমেইনটা Resend-এ যাচাই করা থাকতে হবে)।

এ দুটো না থাকলে ইমেইল যায় না, আর সাইটের বাকি সব আগের মতোই চলে।

## প্রিভিউ

`preview` ব্রাঞ্চে push করলে Cloudflare একটা আলাদা প্রিভিউ সাইট বানায়, যার নিজের ডাটাবেস আছে (`productly-preview`)। প্রিভিউর build-এ `scripts/preview-migrate.mjs` ওই ডাটাবেসে migration চালায়। `main`-এ push করলে তবেই লাইভ সাইট বদলায়।

## ব্যাকআপ

D1-এর Time Travel সবসময় চালু থাকে: ফ্রি প্ল্যানে গত ৭ দিনের যেকোনো মিনিটে ডাটাবেস ফেরানো যায় (`wrangler d1 time-travel restore productly --timestamp=...`)।

## যা এখনো নেই

WhatsApp-এ স্বয়ংক্রিয় ডেলিভারি (WhatsApp Business API লাগে), ইংরেজি অ্যাডমিন প্যানেল।

## লোকালে চালানো

```bash
npm install
cp .dev.vars.example .dev.vars     # নিজের মান বসান
npm run db:local
npx wrangler d1 execute productly --local --file seed/test-product.sql
npm run dev                        # http://localhost:8787
```

## Cloudflare-এ তোলা

1. `npx wrangler login`
2. `npx wrangler d1 create productly` → যে `database_id` আসে সেটা `wrangler.jsonc`-এ বসান।
3. `npm run db:remote`
4. **BD Pay key (secret):** `npx wrangler secret put BDPAY_API_KEY` চালিয়ে key পেস্ট করুন, অথবা ড্যাশবোর্ডে Worker → Settings → **Runtime** variables and secrets-এ Secret হিসেবে যোগ করুন (Builds-এর ভেতরের Variables অংশে নয়)। key কখনো কোডে, `wrangler.jsonc`-এ বা git-এ রাখবেন না।
5. `npm run deploy` → একটা `*.workers.dev` ঠিকানা পাবেন।
6. অ্যাডমিন ইউজার ও সেটআপ টোকেন ঢোকান (ওপরে "অ্যাডমিন লগইন" দেখুন)।

## BD Pay ড্যাশবোর্ডে

- Brand-এর **IP whitelist বন্ধ** রাখুন (Worker-এর IP স্থির নয়)।
- Domain lock চালু করলে সাইটের ডোমেইন তালিকায় দিন।

## প্রথম লাইভ পরীক্ষা (স্যান্ডবক্স নেই, তাই ৳10 দিয়ে)

```bash
npx wrangler d1 execute productly --remote --file seed/test-product.sql
```

1. টেস্ট প্রোডাক্ট কিনুন। সফল হলে অর্ডার `paid` হয় কি না দেখুন।
2. সাকসেস পেজ রিফ্রেশ করুন: অবস্থা একই থাকবে, নতুন কিছু ঘটবে না।
3. মাঝপথে বাতিল করুন: অর্ডার `paid` হবে না।
4. অ্যাডমিনে অর্ডারটা `pending` দেখালে তার মানে BD Pay-এর জানানো অঙ্ক আর অর্ডারের মোট মেলেনি (সম্ভবত ফি)। তখন `worker/payments.ts`-এর amount মেলানোর নিয়ম বদলাতে হবে।

পরীক্ষা শেষে: `update products set is_active = 0 where id = 'prod-test'`।

## পেমেন্টের নিয়ম

- BD Pay-এর webhook স্বাক্ষরিত নয়, তাই ওর ফিল্ডে ভরসা নেই। প্রতিবার সার্ভার নিজে verify ডাকে।
- অর্ডার `paid` হয় শুধু যখন verify-এর status `COMPLETED` আর amount অর্ডারের মোটের সমান।
- একই transaction যতবারই আসুক, অর্ডার একবারই `paid` হয়।
- `PENDING`-এ ডেলিভারি নয়; ৫ মিনিট পরপর cron আবার যাচাই করে।

## VPS-এ চালানো (Hostinger + HestiaCP)

`worker/`-এর কোড একই থাকে। `server/` ফোল্ডার D1-এর জায়গায় SQLite, static ফাইল আর ৫ মিনিটের cron চালায়।

1. `npm run build:vps`
2. `build/`, `dist/`, `migrations/`, `deploy/` (প্রথমবার ডাটা আনতে `d1.sql`-ও) একটা `tar.gz` করে সার্ভারে তুলুন।
3. সার্ভারে root হিসেবে: আর্কাইভ খুলে `bash deploy/install.sh`। আপডেটের সময়ও একই কাজ; ডাটাবেস মোছে না।
4. BD Pay key: `bash deploy/set-key.sh`
5. ডাটাবেস `/var/lib/productly/productly.sqlite`, দৈনিক ব্যাকআপ `/var/lib/productly/backups/` (১৪ দিন)। লগ: `journalctl -u productly`

ব্যাকআপ একই সার্ভারে থাকে, তাই মাঝে মাঝে অন্য কোথাও কপি রাখুন।
