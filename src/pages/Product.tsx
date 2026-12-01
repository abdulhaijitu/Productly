import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type ProductDetail } from '../api';
import { useSite, waLink } from '../App';
import { useI18n, type Key } from '../i18n';

const LICENSES = ['official', 'shared', 'own_email'];

export default function Product() {
  const { slug } = useParams();
  const site = useSite();
  const { t, money, pick, pickList } = useI18n();
  const [data, setData] = useState<ProductDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [picked, setPicked] = useState(0);

  useEffect(() => {
    setData(null); setMissing(false); setPicked(0);
    api<ProductDetail>(`/api/products/${slug}`).then(setData).catch(() => setMissing(true));
  }, [slug]);

  if (missing) return <main className="p-10 text-center text-lg">{t('product.missing')} <Link className="text-brand font-semibold" to="/">{t('product.viewAll')}</Link></main>;
  if (!data) return <main className="p-10 text-center text-muted">{t('common.loading')}</main>;

  const { product: p, plans } = data;
  const plan = plans[picked];
  const category = pick(p.category_name, p.category_name_en);
  const summary = pick(p.summary, p.summary_en);
  const description = pick(p.description, p.description_en);
  const features = pickList(p.features, p.features_en);
  return (
    <main className="px-4 md:px-8 pt-6 pb-12">
      <div className="max-w-6xl mx-auto flex flex-col gap-6">
        <div className="text-sm text-muted"><Link to="/">{t('nav.home')}</Link> / {category} / {p.name}</div>
        <div className="grid gap-10 md:grid-cols-2 items-start">
          {p.image_key
            ? <img src={p.image_key} alt="" className="w-full max-h-[420px] object-cover rounded-[20px] border border-line" />
            : <div className="min-h-64 md:min-h-[420px] rounded-[20px] bg-orange-100 border border-orange-200 flex items-center justify-center text-brand-ink font-display font-bold text-8xl">{p.name.charAt(0)}</div>}
          <div className="flex flex-col gap-4">
            <span className="self-start text-sm font-semibold text-brand-ink bg-orange-100 px-3 py-1 rounded-full">{category}</span>
            <h1 className="font-display font-bold text-4xl leading-tight m-0">{p.name}</h1>
            {summary && <p className="text-[17px] text-muted leading-relaxed m-0">{summary}</p>}
            {plans.length > 1 && (
              <div className="flex flex-col gap-2.5">
                <span className="font-semibold text-[15px]">{t('product.choose')}</span>
                <div className="flex flex-wrap gap-2.5">
                  {plans.map((pl, i) => (
                    <button type="button" key={pl.id} onClick={() => setPicked(i)} aria-pressed={i === picked}
                      className={`min-h-12 px-5 rounded-xl border-2 font-semibold cursor-pointer ${i === picked ? 'bg-brand-soft border-brand text-brand-ink' : 'bg-white border-stone-300'}`}>{pick(pl.label, pl.label_en)}</button>
                  ))}
                </div>
              </div>
            )}
            {plan && (
              <div className="flex items-baseline gap-2.5">
                <span className="font-display font-bold text-4xl">{money(plan.price)}</span>
                {plan.compare_price && <s className="text-muted">{money(plan.compare_price)}</s>}
                <span className="text-[15px] text-muted">{pick(plan.label, plan.label_en)}</span>
              </div>
            )}
            <dl className="bg-white border border-line rounded-[14px] px-4 py-3.5 m-0 flex flex-col gap-2 text-[15px]">
              {LICENSES.includes(p.license_type) && <div className="flex justify-between gap-3"><dt className="text-muted">{t('product.license')}</dt><dd className="m-0 font-semibold">{t(`product.license.${p.license_type}` as Key)}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-muted">{t('product.delivery')}</dt><dd className="m-0 font-semibold">{pick(p.delivery_note, p.delivery_note_en) || t('product.deliveryDefault')}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted">{t('product.stock')}</dt><dd className={`m-0 font-semibold ${plan?.in_stock ? 'text-green-800' : 'text-red-800'}`}>{plan?.in_stock ? t('product.inStock') : t('product.outOfStock')}</dd></div>
            </dl>
            <div className="flex flex-wrap gap-3">
              {plan?.in_stock
                ? <Link to={`/checkout/${p.slug}/${plan.id}`} className="flex-[1_1_220px] h-13.5 flex items-center justify-center rounded-xl bg-brand text-white font-semibold text-lg hover:brightness-95">{t('product.orderNow')}</Link>
                : <span className="flex-[1_1_220px] h-13.5 flex items-center justify-center rounded-xl bg-stone-200 text-stone-600 font-semibold text-lg">{t('product.outOfStock')}</span>}
              <a href={waLink(site)} className="flex-[1_1_180px] h-13.5 flex items-center justify-center rounded-xl bg-white border border-stone-300 font-semibold text-[17px] hover:brightness-95">{t('product.ask')}</a>
            </div>
            <span className="text-sm text-muted">{t('product.noAccount')}</span>
          </div>
        </div>
        {(features.length > 0 || description) && (
          <div className="bg-white border border-line rounded-2xl p-6 flex flex-col gap-3">
            <h2 className="font-display font-semibold text-xl m-0">{t('product.whatYouGet')}</h2>
            {features.length > 0 && <ul className="m-0 pl-5 leading-relaxed">{features.map((f) => <li key={f}>{f}</li>)}</ul>}
            {description && <p className="m-0 leading-relaxed whitespace-pre-line">{description}</p>}
          </div>
        )}
      </div>
    </main>
  );
}
