import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { useSite, waLink } from '../App';
import { useI18n, type Key } from '../i18n';

type State = 'checking' | 'paid' | 'pending' | 'failed' | 'unknown';

const VIEW: Record<Exclude<State, 'checking'>, { mark: string; cls: string }> = {
  paid: { mark: '✓', cls: 'bg-green-100 text-green-800' },
  pending: { mark: '…', cls: 'bg-amber-100 text-amber-800' },
  failed: { mark: '!', cls: 'bg-red-100 text-red-800' },
  unknown: { mark: '?', cls: 'bg-stone-200 text-stone-700' },
};

export default function PaymentResult({ cancelled = false }: { cancelled?: boolean }) {
  const site = useSite();
  const { t } = useI18n();
  const [params] = useSearchParams();
  const txn = params.get('transactionId');
  const [state, setState] = useState<State>(txn ? 'checking' : cancelled ? 'failed' : 'unknown');
  const [orderNo, setOrderNo] = useState<string | null>(() => { try { return sessionStorage.getItem('last_order_no'); } catch { return null; } });

  useEffect(() => {
    if (!txn) return;
    // URL-এর status প্যারামিটার দেখা হয় না: সার্ভার BD Pay-কে জিজ্ঞেস করে উত্তর দেয়।
    api<{ state: Exclude<State, 'checking'>; order_no: string | null }>('/api/payments/confirm', { transactionId: txn })
      .then((r) => { setState(r.state); if (r.order_no) setOrderNo(r.order_no); })
      .catch(() => setState('unknown'));
  }, [txn]);

  if (state === 'checking') return <main className="p-14 text-center text-lg" aria-live="polite">{t('pay.checking')}</main>;
  const v = VIEW[state];
  return (
    <main className="px-4 py-14">
      <div className="max-w-xl mx-auto bg-white border border-line rounded-[18px] px-8 py-9 flex flex-col items-center gap-4 text-center" aria-live="polite">
        <span aria-hidden="true" className={`w-16 h-16 rounded-full flex items-center justify-center font-display font-bold text-3xl ${v.cls}`}>{v.mark}</span>
        <h1 className="font-display font-bold text-[28px] m-0">{t(`pay.${state}.title` as Key)}</h1>
        <p className="m-0 text-[17px] leading-relaxed text-stone-700">{t(`pay.${state}.body` as Key)}</p>
        {orderNo && <p className="m-0 w-full bg-ground border border-line rounded-xl px-4 py-3 flex justify-between text-[15px]"><span className="text-muted">{t('pay.orderNo')}</span><strong>{orderNo}</strong></p>}
        <div className="w-full flex flex-wrap gap-3">
          <Link to={state === 'failed' ? '/' : '/track'} className="flex-[1_1_200px] h-13 flex items-center justify-center rounded-xl bg-brand text-white font-semibold text-[17px] hover:brightness-95">{state === 'failed' ? t('pay.retry') : t('pay.track')}</Link>
          <a href={waLink(site)} className="flex-[1_1_200px] h-13 flex items-center justify-center rounded-xl bg-white border border-stone-300 font-semibold text-[17px] hover:brightness-95">{t('pay.help')}</a>
        </div>
      </div>
    </main>
  );
}
