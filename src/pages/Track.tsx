import { useState, type FormEvent } from 'react';
import { api } from '../api';
import { useSite } from '../App';
import { useI18n, type Key } from '../i18n';

const inputCls = 'h-12.5 px-3.5 border border-stone-400 rounded-[10px] text-base bg-white';

interface Result { order: { order_no: string; total: number; payment_status: string; delivery_status: string }; items: { product_name: string; plan_label: string }[] }

export default function Track() {
  const { t, lang, money, errorText } = useI18n();
  const site = useSite();
  const [remind, setRemind] = useState<'idle' | 'sent'>('idle');
  const [remindError, setRemindError] = useState('');
  const [res, setRes] = useState<Result | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const last = (() => { try { return sessionStorage.getItem('last_order_no') ?? ''; } catch { return ''; } })();

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError(''); setRes(null);
    try { setRes(await api<Result>('/api/orders/track', { order_no: f.get('order_no'), contact: f.get('contact') })); }
    catch (err) { setError(errorText(err)); }
    setBusy(false);
  }

  async function sendReminder(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setRemindError('');
    try { await api('/api/orders/remind', { email: new FormData(e.currentTarget).get('email'), lang }); setRemind('sent'); }
    catch (err) { setRemindError(errorText(err)); }
  }

  const rows: [string, string][] = res ? [
    [t('track.order'), res.order.order_no],
    [t('track.product'), res.items.map((i) => `${i.product_name} (${i.plan_label})`).join(', ')],
    [t('track.total'), money(res.order.total)],
    [t('track.payment'), t(`status.${res.order.payment_status}` as Key)],
    [t('track.delivery'), t(`delivery.${res.order.delivery_status}` as Key)],
  ] : [];

  return (
    <main className="px-4 py-10">
      <div className="max-w-xl mx-auto flex flex-col gap-5">
        <form onSubmit={submit} className="bg-white border border-line rounded-[18px] p-7 flex flex-col gap-4">
          <h1 className="font-display font-bold text-[28px] m-0">{t('track.title')}</h1>
          <label className="flex flex-col gap-1.5 font-semibold text-[15px]">{t('track.orderNo')}
            <input name="order_no" required defaultValue={last} placeholder="PRD-XXXXXXXXXX" className={inputCls} /></label>
          <label className="flex flex-col gap-1.5 font-semibold text-[15px]">{t('track.contact')}
            <input name="contact" required className={inputCls} /></label>
          {error && <p role="alert" className="m-0 text-red-800 font-semibold">{error}</p>}
          <button type="submit" disabled={busy} className="h-13 rounded-xl bg-brand text-white font-semibold text-[17px] cursor-pointer hover:brightness-95 disabled:opacity-60">{busy ? t('track.searching') : t('track.submit')}</button>
        </form>
        {res && (
          <dl className="bg-white border border-line rounded-[18px] p-6 m-0 flex flex-col gap-2.5" aria-live="polite">
            {rows.map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="m-0 font-semibold text-right">{v}</dd></div>)}
          </dl>
        )}
        {site?.email_enabled && (
          <details className="bg-white border border-line rounded-[18px] px-7 py-4">
            <summary className="min-h-11 flex items-center cursor-pointer font-semibold text-brand">{t('track.forgot')}</summary>
            <form onSubmit={sendReminder} className="flex flex-col gap-3 pt-2 pb-3">
              <p className="m-0 text-muted text-[15px]">{t('track.forgotIntro')}</p>
              <label className="flex flex-col gap-1.5 font-semibold text-[15px]">{t('checkout.email')}
                <input name="email" type="email" required autoComplete="email" className={inputCls} /></label>
              {remindError && <p role="alert" className="m-0 text-red-800 font-semibold">{remindError}</p>}
              {remind === 'sent' && <p role="status" className="m-0 text-green-800 font-semibold">{t('track.sent')}</p>}
              <button type="submit" className="h-12 rounded-xl bg-white border border-stone-300 font-semibold cursor-pointer hover:border-brand">{t('track.send')}</button>
            </form>
          </details>
        )}
      </div>
    </main>
  );
}
