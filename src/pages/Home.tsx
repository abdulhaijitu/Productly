import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type ProductCard } from '../api';
import { useSite, waLink } from '../App';
import { useI18n } from '../i18n';

const TINTS = [['#FFEDD5', '#9A3412'], ['#DBEAFE', '#1E40AF'], ['#DCFCE7', '#166534'], ['#F3E8FF', '#6B21A8']];

export default function Home() {
  const site = useSite();
  const { t, lang, money, pick } = useI18n();
  const [cat, setCat] = useState<string | null>(null);
  const [products, setProducts] = useState<ProductCard[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setProducts(null); setFailed(false);
    api<{ products: ProductCard[] }>(`/api/products${cat ? `?category=${encodeURIComponent(cat)}` : ''}`)
      .then((r) => setProducts(r.products)).catch(() => setFailed(true));
  }, [cat]);

  const s = site?.settings ?? {};
  // অ্যাডমিনের সেটিংসে লেখা থাকলে সেটা, নাহলে ডিফল্ট অনুবাদ
  const heroTitle = (lang === 'en' ? s['hero.title_en'] : s['hero.title']) || t('home.heroTitle');
  const heroSubtitle = (lang === 'en' ? s['hero.subtitle_en'] : s['hero.subtitle']) || t('home.heroSubtitle');
  const steps = [1, 2, 3].map((n) => [n.toLocaleString(lang === 'bn' ? 'bn-BD' : 'en-US'), t(`home.step${n}` as 'home.step1'), t(`home.step${n}d` as 'home.step1d')]);
  const chip = (active: boolean) => `flex-none min-h-12 px-4 rounded-xl border font-semibold text-[15px] cursor-pointer ${active ? 'bg-brand-soft border-brand text-brand-ink' : 'bg-white border-line hover:border-brand'}`;

  return (
    <main>
      <section className="px-4 md:px-8 pt-12 pb-10">
        <div className="max-w-6xl mx-auto grid gap-10 md:grid-cols-[1.25fr_1fr] items-center">
          <div className="flex flex-col gap-5 items-start">
            <span className="text-sm font-semibold text-brand-ink bg-orange-100 px-3 py-1.5 rounded-full">{t('home.tag')}</span>
            <h1 className="font-display font-bold text-4xl md:text-[52px] leading-[1.15] m-0">{heroTitle}</h1>
            <p className="text-lg text-muted m-0 leading-relaxed">{heroSubtitle}</p>
            <div className="flex flex-wrap gap-3">
              <a href="#products" className="h-13 px-6 flex items-center rounded-xl bg-brand text-white font-semibold text-[17px] hover:brightness-95">{t('home.browse')}</a>
              <a href={waLink(site)} className="h-13 px-6 flex items-center rounded-xl bg-white border border-stone-300 font-semibold text-[17px] hover:brightness-95">{t('home.whatsapp')}</a>
            </div>
          </div>
          <div className="bg-white border border-line rounded-[20px] p-7 flex flex-col gap-4">
            <h2 className="font-display font-semibold text-xl m-0">{t('home.howTitle')}</h2>
            {steps.map(([n, title, d]) => (
              <div key={n} className="flex gap-3.5">
                <span className="flex-none w-9 h-9 rounded-full bg-ink text-white flex items-center justify-center font-semibold">{n}</span>
                <div><div className="font-semibold text-[17px]">{title}</div><div className="text-[15px] text-muted">{d}</div></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-4 md:px-8 pb-8">
        <div className="max-w-6xl mx-auto flex gap-2.5 overflow-x-auto pb-1">
          <button type="button" onClick={() => setCat(null)} aria-pressed={cat === null} className={chip(cat === null)}>{t('home.all')}</button>
          {site?.categories.map((c) => (
            <button type="button" key={c.id} onClick={() => setCat(c.slug)} aria-pressed={cat === c.slug} className={chip(cat === c.slug)}>{pick(c.name, c.name_en)}</button>
          ))}
        </div>
      </section>

      <section id="products" className="px-4 md:px-8 pb-16">
        <div className="max-w-6xl mx-auto flex flex-col gap-6">
          <h2 className="font-display font-bold text-3xl m-0">{t('home.products')}</h2>
          {failed && <p className="text-red-800">{t('home.loadFailed')}</p>}
          {!failed && products === null && <p className="text-muted">{t('common.loading')}</p>}
          {products?.length === 0 && <p className="text-muted">{t('home.empty')}</p>}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 md:gap-5">
            {products?.map((p, i) => (
              <Link key={p.id} to={`/p/${p.slug}`} className="flex flex-col bg-white border border-line rounded-2xl overflow-hidden hover:border-brand">
                {p.image_key
                  ? <img src={p.image_key} alt="" loading="lazy" className="h-32 w-full object-cover" />
                  : <div className="h-32 flex items-center justify-center font-display font-bold text-5xl" style={{ background: TINTS[i % 4][0], color: TINTS[i % 4][1] }}>{p.name.charAt(0)}</div>}
                <div className="p-4 flex flex-col gap-2">
                  <span className="text-[13px] text-muted">{pick(p.category_name, p.category_name_en)}</span>
                  <span className="font-semibold text-[17px] leading-snug min-h-12">{p.name}</span>
                  <span className="font-display font-bold text-xl">{money(p.min_price)} <span className="font-sans font-normal text-sm text-muted">/ {pick(p.min_label, p.min_label_en)}</span></span>
                  <span className="h-11 flex items-center justify-center rounded-[10px] bg-brand-soft border border-brand-line text-brand-ink font-semibold text-[15px]">{t('home.order')}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
