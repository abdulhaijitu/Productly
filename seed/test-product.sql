-- লাইভ পেমেন্ট পরীক্ষার জন্য ৳10-এর একটা টেস্ট প্রোডাক্ট। পরীক্ষা শেষে is_active = 0 করুন।
insert or ignore into products (id, category_id, name, slug, summary, features, license_type, delivery_note, stock_mode, is_featured, is_active)
values ('prod-test', 'cat-ai', 'টেস্ট প্রোডাক্ট', 'test-product', 'পেমেন্ট পরীক্ষার জন্য। আসল প্রোডাক্ট নয়।', '["পেমেন্ট ফ্লো পরীক্ষা"]', 'unspecified', 'পরীক্ষামূলক', 'unlimited', 1, 1);
insert or ignore into product_plans (id, product_id, label, price, sort_order)
values ('plan-test', 'prod-test', 'একবার', 1000, 1);
