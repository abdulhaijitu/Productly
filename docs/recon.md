# Recon map: Productly (web)

Scope: productlybd.com এর ক্রেতা-দিকের মূল ফ্লো: প্রোডাক্ট খোঁজা, অর্ডার, পেমেন্ট, ডেলিভারি ট্র্যাক
For: Jitu-র নিজের ব্যবসা (নিজের সাইটের রিডিজাইন, অন্য কারও অ্যাপের ক্লোন নয়)
Date: 2026-11-26

> সতর্কতা: ২৬ নভেম্বর ২০২৬ সন্ধ্যায় সাইটের হোমপেজ ও /products সাদা পেজ দেখিয়েছে (`#root` খালি, কনসোলে কোনো এরর ধরা পড়েনি)। তাই স্ক্রিন ও ফ্লো-র তথ্য ২০-২১ নভেম্বরের অডিট থেকে নেওয়া, আজ নতুন করে যাচাই হয়নি।

## Sources

| # | source | URL | notes |
| --- | --- | --- | --- |
| 1 | লাইভ সাইট | https://productlybd.com/ | আজ সাদা পেজ; শুধু মেটা ট্যাগ পড়া গেছে |
| 2 | আগের অডিট (২০-২১ নভেম্বর) | এই প্রজেক্টের আগের চ্যাট | সব পেজ, চেকআউট, অ্যাডমিন দেখা হয়েছিল |
| 3 | মালিকের সিদ্ধান্ত | এই প্রজেক্টের আগের চ্যাট | শুধু ডিজিটাল প্রোডাক্ট; সরল হোমপেজ; কম্প্যাক্ট ফুটার; BD Pay; গেস্ট চেকআউট |

## Core loop

ক্রেতা একটা ডিজিটাল প্রোডাক্ট বাছে, bKash/Nagad এ টাকা দেয়, WhatsApp বা ইমেইলে ডেলিভারি পায়।

## Screens

| ID | screen | route | purpose | key components | states seen |
| --- | --- | --- | --- | --- | --- |
| S01 | হোমপেজ | / | প্রথম ধারণা, প্রোডাক্টে নেওয়া | হেডার, হিরো, ক্যাটাগরি, প্রোডাক্ট গ্রিড, ফুটার | filled; আজ blank |
| S02 | প্রোডাক্ট লিস্ট | /products | খোঁজা ও ফিল্টার | সার্চ, ক্যাটাগরি চিপ, সর্ট, কার্ড | filled; আজ blank |
| S03 | প্রোডাক্ট ডিটেইল | /products/:slug (অনুমান) | সিদ্ধান্ত ও অর্ডার | ছবি, দাম, প্ল্যান, অর্ডার বাটন | filled |
| S04 | বান্ডেল | /bundles | একসাথে কেনা | বান্ডেল কার্ড | filled, error (আগে একবার ভাঙা ছিল) |
| S05 | চেকআউট | /checkout | ৪ ধাপে অর্ডার | ফর্ম, পেমেন্ট পদ্ধতি, রিভিউ | filled |
| S06 | অর্ডার ট্র্যাক | /track-order | অর্ডারের অবস্থা | অর্ডার নম্বর ইনপুট, স্ট্যাটাস | empty, filled |
| S07 | FAQ | /faq | প্রশ্নের উত্তর | অ্যাকর্ডিয়ন | filled |
| S08 | যোগাযোগ | /contact | সাপোর্ট | ফর্ম, WhatsApp | filled |
| S09 | লগইন | /login | অ্যাকাউন্ট | ফর্ম | filled, error |
| S10 | সাইনআপ | /signup | অ্যাকাউন্ট | ফর্ম | filled, error |
| S11 | ড্যাশবোর্ড | /dashboard | নিজের অর্ডার | অর্ডার লিস্ট | empty, filled |
| S12 | রিফান্ড নীতি | /refund-policy (অনুমান) | আস্থা | টেক্সট | filled |
| S13 | শর্তাবলী | /terms (অনুমান) | আইনি | টেক্সট | filled |
| S14 | গোপনীয়তা | /privacy (অনুমান) | আইনি | টেক্সট | filled |
| S15 | অ্যাডমিন | /admin | অর্ডার, প্রোডাক্ট, স্টক চালানো | ১৪টি সাইডবার পেজ | filled, error (Downloads পেজ HTTP 400) |

## Flows

```
F01 ক্রেতা একটা প্রোডাক্ট কেনে (গেস্ট)
    S01 -> S03 -> S05 (তথ্য -> পেমেন্ট -> রিভিউ -> নিশ্চিত)
    happy path clicks: এখন প্রায় ৭-৮; লক্ষ্য ৪
    edge: পেমেন্ট ব্যর্থ, স্টক শেষ, ভুল WhatsApp নম্বর, পেমেন্ট হয়েছে কিন্তু অর্ডার তৈরি হয়নি

F02 ক্রেতা অর্ডারের অবস্থা দেখে
    S06
    edge: ভুল অর্ডার নম্বর, পেমেন্ট পেন্ডিং

F03 ক্রেতা ক্যাটাগরি ধরে খোঁজে
    S01 -> S02 -> S03
    edge: ক্যাটাগরিতে কোনো প্রোডাক্ট নেই

F04 অ্যাডমিন অর্ডার ডেলিভারি করে
    S15 অর্ডার -> স্টক থেকে কী/অ্যাকাউন্ট -> ডেলিভার্ড
    edge: একই কী দুইজনকে, স্টক শেষ
```

## Components

| component | variants | states | used on |
| --- | --- | --- | --- |
| Button | primary, secondary, ghost | default, hover, focus, disabled, loading | all |
| Header | desktop, mobile (hamburger) | default, sticky | all |
| Category chip | default, active | default, hover | S01, S02 |
| Product card | default, discount badge, stock-out | default, hover | S01, S02 |
| Plan selector | pills | default, selected, disabled | S03 |
| Info row box | license, delivery, stock | default | S03 |
| Form field | text, email, phone | default, focus, error | S05, S08, S09, S10 |
| Order status | pending, paid, delivered, cancelled | - | S06, S11 |
| Footer | compact | default | all |

## Inferred data model

```
Product   id, name, slug, category_id, description, image, price, compare_price,
          license_type, delivery_type, stock_mode (unlimited | manual | keys), is_active
          evidence: S02, S03, admin Add Product
          confidence: high

Category  id, name, icon, is_active
          evidence: S01, S02, admin
          confidence: high

Order     id, order_no (PRD-...), email, whatsapp, user_id?, total, status, payment_method, payment_ref
          evidence: S05, S06, admin orders
          confidence: high

OrderItem order_id, product_id, plan, price, delivered_payload
          evidence: S05 review step
          confidence: medium

StockKey  id, product_id, value, status (free | reserved | sold), order_id
          evidence: আগের চ্যাটে ডিজাইন করা স্টক সিস্টেম; এখনো তৈরি কি না জানা নেই
          confidence: guess

User      id, email, name, role
          evidence: S09-S11, admin users
          confidence: high

Coupon    code, type, amount, expiry
          evidence: admin sidebar
          confidence: medium
```

Relationships: Category 1-n Product, Order 1-n OrderItem, Product 1-n StockKey, User 1-n Order (ঐচ্ছিক, গেস্ট অর্ডারে user নেই)

## Feature matrix

See `features.csv`. Must: 11, should: 6, could: 3, skip: 2.

## Out of scope

- হোস্টিং, ডোমেইন, SaaS/ম্যানেজমেন্ট সফটওয়্যার (মালিকের সিদ্ধান্ত: শুধু ডিজিটাল প্রোডাক্ট)
- বানানো সোশ্যাল প্রুফ (কাস্টমার সংখ্যা, রিভিউ, sold count) যা আসল ডাটার সাথে মেলে না
- ব্র্যান্ডগুলোর লোগো ও ট্রেডমার্ক করা ছবি (নাম লেখা যাবে, তাদের আর্টওয়ার্ক নিজের বলে নয়)

## Size

Screens 15, flows 4, entities 7. Hard parts: পেমেন্ট গেটওয়ে (BD Pay, স্যান্ডবক্স নেই), স্টক রিজার্ভেশন (একই কী দুইবার বিক্রি ঠেকানো), ডেলিভারি নোটিফিকেশন (WhatsApp/ইমেইল)। Size: M (কয়েক সপ্তাহ), কারণ ভিত্তি আগে থেকেই Lovable এ আছে।
