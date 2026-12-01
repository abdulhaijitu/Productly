import { useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api, type ProductDetail } from '../api';
import { useI18n } from '../i18n';

const inputCls = 'h-12.5 px-3.5 border border-stone-400 rounded-[10px] text-base bg-white';

export default function Checkout() {
  const { slug, planId } = useParams();
  const { t, lang, money, pick, errorText } = useI18n();
  const [data, setData] = useState<ProductDetail | null>(null);
  const [missing, setMissing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [code, setCode] = useState('');
  const [coupon, setCoupon] = useState<{ code: string; discount: number } | null>(null);
  const [couponError, setCouponError] = useState('');

  useEffect(() => {
    api<ProductDetail>(`/api/products/${slug}`).then(setData).catch(() => setMissing(true));
  }, [slug]);

  const plan = data?.plans.find((pl) => pl.id === planId);
  if (missing || (data && !plan)) return <main className="p-10 text-center text-lg">{t('product.missing')} <Link className="text-brand font-semibold" to="/">{t('product.viewAll')}</Link></main>;
  if (!data || !plan) return <main className="p-10 text-center text-muted">{t('common.loading')}</main>;

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return; // ডাবল ক্লিকে দুই অর্ডার নয়
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try {
      const r = await api<{ order_no: string; payment_url: string }>('/api/orders', {
        plan_id: planId, email: f.get('email'), whatsapp: f.get('whatsapp'), name: f.get('name'), lang, coupon: coupon?.code ?? '',
      });
      try { sessionStorage.setItem('last_order_no', r.order_no); } catch { /* না রাখা গেলেও পেমেন্ট চলবে */ }
      window.location.href = r.payment_url;
    } catch (err) {
      setError(errorText(err)); setBusy(false);
    }
  }

  async function applyCoupon() {
    setCouponError(''); setCoupon(null);
    if (!code.trim()) return;
    try {
      const r = await api<{ discount: number }>('/api/coupons/check', { code, plan_id: planId });
      setCoupon({ code: code.trim(), discount: r.discount });
    } catch (err) { setCouponError(errorText(err)); }
  }
  const total = plan.price - (coupon?.discount ?? 0);
  const planLabel = pick(plan.label, plan.label_en);

  return (
    <main className="px-4 md:px-8 pt-8 pb-14">
      <div className="max-w-5xl mx-auto grid gap-8 md:grid-cols-[1.4fr_1fr] items-start">
        <form onSubmit={submit} className="bg-white border border-line rounded-[18px] p-7 flex flex-col gap-5">
          <div>
            <h1 className="font-display font-bold text-[28px] m-0">{t('checkout.title')}</h1>
            <p className="mt-1.5 mb-0 text-muted">{t('checkout.intro')}</p>
          </div>
          <label className="flex flex-col gap-1.5 font-semibold text-[15px]">{t('checkout.email')}
            <input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className={inputCls} /></label>
          <label className="flex flex-col gap-1.5 font-semibold text-[15px]">{t('checkout.whatsapp')}
            <input name="whatsapp" type="tel" required autoComplete="tel" placeholder="01XXXXXXXXX" className={inputCls} /></label>
          <label className="flex flex-col gap-1.5 font-semibold text-[15px]"><span>{t('checkout.name')} <span className="font-normal text-muted">{t('checkout.optional')}</span></span>
            <input name="name" type="text" autoComplete="name" maxLength={80} className={inputCls} /></label>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="coupon" className="font-semibold text-[15px]">{t('checkout.coupon')} <span className="font-normal text-muted">{t('checkout.optional')}</span></label>
            <div className="flex gap-2">
              <input id="coupon" value={code} onChange={(e) => { setCode(e.target.value); setCoupon(null); setCouponError(''); }} autoComplete="off" className={`${inputCls} flex-1 min-w-0 uppercase`} />
              <button type="button" onClick={applyCoupon} className="h-12.5 px-4 rounded-[10px] bg-white border border-stone-300 font-semibold cursor-pointer hover:border-brand">{t('checkout.apply')}</button>
            </div>
            {coupon && <p role="status" className="m-0 text-green-800 font-semibold text-[15px]">{t('checkout.couponApplied', { amount: money(coupon.discount) })}</p>}
            {couponError && <p role="alert" className="m-0 text-red-800 font-semibold text-[15px]">{couponError}</p>}
          </div>
          <div className="bg-brand-soft border border-brand-line rounded-xl px-4 py-3.5 text-[15px] leading-relaxed text-orange-900">{t('checkout.notice')}</div>
          {error && <p role="alert" className="m-0 text-red-800 font-semibold">{error}</p>}
          <button type="submit" disabled={busy} className="h-14 rounded-xl bg-brand text-white font-semibold text-lg cursor-pointer hover:brightness-95 disabled:opacity-60 disabled:cursor-wait">
            {busy ? t('checkout.opening') : t('checkout.pay', { amount: money(total) })}
          </button>
        </form>
        <aside className="bg-white border border-line rounded-[18px] p-6 flex flex-col gap-3.5">
          <h2 className="font-display font-semibold text-xl m-0">{t('checkout.yourOrder')}</h2>
          <div><div className="font-semibold">{data.product.name}</div><div className="text-sm text-muted">{planLabel}</div></div>
          {coupon && (
            <div className="border-t border-line pt-3 flex flex-col gap-1.5 text-[15px]">
              <div className="flex justify-between"><span className="text-muted">{t('checkout.subtotal')}</span><span>{money(plan.price)}</span></div>
              <div className="flex justify-between text-green-800"><span>{t('checkout.discount')} ({coupon.code.toUpperCase()})</span><span>− {money(coupon.discount)}</span></div>
            </div>
          )}
          <div className="border-t border-line pt-3 flex justify-between font-bold text-xl"><span>{t('checkout.total')}</span><span>{money(total)}</span></div>
          <div className="text-sm text-muted">{t('product.delivery')}: {pick(data.product.delivery_note, data.product.delivery_note_en) || t('product.deliveryDefault')}</div>
        </aside>
      </div>
    </main>
  );
}
