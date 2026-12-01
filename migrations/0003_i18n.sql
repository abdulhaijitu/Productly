-- দুই ভাষা: ইংরেজি (প্রাথমিক) ও বাংলা। ক্যাটাগরির ইংরেজি নাম আর হিরোর ইংরেজি লেখা।
alter table categories add column name_en text;
update categories set name_en = 'AI Tools' where id = 'cat-ai';
update categories set name_en = 'Subscriptions' where id = 'cat-sub';
update categories set name_en = 'Software & Apps' where id = 'cat-soft';
update categories set name_en = 'Graphics & Templates' where id = 'cat-gfx';
update categories set name_en = 'Courses & E-books' where id = 'cat-course';
update categories set name_en = 'Audio & Video' where id = 'cat-av';
insert or ignore into settings (key, value, is_public) values
  ('hero.title_en', '"AI tools, software and subscriptions, all in one place"', 1),
  ('hero.subtitle_en', '"Easy payment, delivery by WhatsApp and email. No account needed."', 1);
