import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { api, errorText, taka } from '../api';
import { btnPlain, btnPrimary, card, Field, inputCls, Msg, useLoad, when } from './Admin';

const PAY: Record<string, [string, string]> = {
  paid: ['পরিশোধিত', 'bg-green-100 text-green-800'], pending: ['যাচাই চলছে', 'bg-amber-100 text-amber-800'],
  failed: ['সফল হয়নি', 'bg-red-100 text-red-800'], unpaid: ['অপরিশোধিত', 'bg-stone-200 text-stone-700'], refunded: ['রিফান্ড', 'bg-stone-200 text-stone-700'],
};
const DELIVERY: Record<string, string> = { waiting: 'অপেক্ষায়', delivered: 'দেওয়া হয়েছে', cancelled: 'বাতিল' };
const FILTERS: [string, string][] = [['', 'সব'], ['to_deliver', 'ডেলিভারি বাকি'], ['pending', 'যাচাই চলছে'], ['paid', 'পরিশোধিত'], ['failed', 'সফল হয়নি']];

export const PayBadge = ({ status }: { status: string }) => (
  <span className={`px-2.5 py-1 rounded-full font-semibold text-sm whitespace-nowrap ${PAY[status]?.[1] ?? ''}`}>{PAY[status]?.[0] ?? status}</span>
);

interface Row { id: string; order_no: string; email: string; whatsapp: string; total: number; payment_status: string; delivery_status: string; created_at: string }

export function Orders() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const q = params.get('q') ?? '';
  const { data, error } = useLoad<{ orders: Row[] }>(`/api/admin/orders?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`);
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">অর্ডার</h1>
      <div className="flex flex-wrap gap-2">
        {FILTERS.map(([v, label]) => (
          <button type="button" key={v} aria-pressed={status === v} onClick={() => setParams(v ? { status: v } : {})}
            className={`min-h-11 px-4 rounded-lg border font-semibold cursor-pointer ${status === v ? 'bg-brand-soft border-brand text-brand-ink' : 'bg-white border-stone-300'}`}>{label}</button>
        ))}
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get('q') ?? '').trim(); setParams(v ? { q: v } : {}); }} className="flex gap-2">
        <input name="q" defaultValue={q} aria-label="অর্ডার খুঁজুন" placeholder="অর্ডার নম্বর, ইমেইল বা WhatsApp" className={inputCls} />
        <button type="submit" className={btnPlain}>খুঁজুন</button>
      </form>
      <Msg error={error} />
      {data && data.orders.length === 0 && <p className="text-muted">কোনো অর্ডার পাওয়া যায়নি।</p>}
      {data && data.orders.length > 0 && (
        <div className="overflow-x-auto bg-white border border-line rounded-2xl">
          <table className="w-full text-[15px] border-collapse">
            <thead><tr className="text-left text-muted border-b border-line">
              {['অর্ডার', 'সময়', 'ক্রেতা', 'মোট', 'পেমেন্ট', 'ডেলিভারি'].map((h) => <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}
            </tr></thead>
            <tbody>
              {data.orders.map((o) => (
                <tr key={o.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 whitespace-nowrap"><Link to={`/admin/orders/${o.id}`} className="text-brand font-semibold">{o.order_no}</Link></td>
                  <td className="px-4 py-3 whitespace-nowrap">{when(o.created_at)}</td>
                  <td className="px-4 py-3">{o.email}<br /><span className="text-muted">+{o.whatsapp}</span></td>
                  <td className="px-4 py-3 whitespace-nowrap">{taka(o.total)}</td>
                  <td className="px-4 py-3"><PayBadge status={o.payment_status} /></td>
                  <td className="px-4 py-3 whitespace-nowrap">{DELIVERY[o.delivery_status]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface Detail {
  order: Record<string, any>;
  items: { id: string; product_name: string; plan_label: string; unit_price: number; delivered_payload: string | null }[];
  events: { source: string; transaction_id: string; gateway_status: string; created_at: string }[];
}

export function OrderDetail() {
  const { id } = useParams();
  const { data, error, reload } = useLoad<Detail>(`/api/admin/orders/${id}`);
  const me = useLoad<{ admin: { role: string } }>('/api/admin/me');
  const navigate = useNavigate();
  const [payload, setPayload] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [msg, setMsg] = useState({ error: '', ok: '' });
  const [busy, setBusy] = useState(false);

  if (error) return <Msg error={error} />;
  if (!data) return <p className="text-muted">লোড হচ্ছে…</p>;
  const o = data.order;
  const text = payload ?? data.items.map((i) => i.delivered_payload).filter(Boolean).join('\n');
  const waText = `Productly অর্ডার ${o.order_no}\n${data.items.map((i) => `${i.product_name} (${i.plan_label})`).join(', ')}\n\n${text}`;

  async function act(path: string, body: unknown, ok: string) {
    setBusy(true); setMsg({ error: '', ok: '' });
    try { await api(`/api/admin/orders/${id}/${path}`, body); setMsg({ error: '', ok }); reload(); }
    catch (e) { setMsg({ error: errorText(e), ok: '' }); }
    setBusy(false);
  }

  const isAdmin = me.data?.admin.role === 'admin'; // সম্পাদনা ও মোছা শুধু অ্যাডমিনের; সার্ভারও একই শর্ত দেখে
  async function saveCustomer(form: HTMLFormElement) {
    const f = new FormData(form);
    setBusy(true); setMsg({ error: '', ok: '' });
    try {
      await api(`/api/admin/orders/${id}`, { email: f.get('email'), whatsapp: f.get('whatsapp'), customer_name: f.get('customer_name') }, 'PATCH');
      setMsg({ error: '', ok: 'ক্রেতার তথ্য সেভ হয়েছে।' }); reload();
    } catch (e) { setMsg({ error: errorText(e), ok: '' }); }
    setBusy(false);
  }
  async function removeOrder() {
    const warn = o.payment_status === 'paid'
      ? `${o.order_no} অর্ডারের টাকা এসেছে (${taka(o.total)})। মুছলে বিক্রির হিসাব থেকেও বাদ যাবে এবং আর ফেরানো যাবে না। তবুও মুছবেন?`
      : `${o.order_no} অর্ডারটি স্থায়ীভাবে মুছে যাবে, আর ফেরানো যাবে না। এগোবেন?`;
    if (!window.confirm(warn)) return;
    setBusy(true); setMsg({ error: '', ok: '' });
    try { await api(`/api/admin/orders/${id}`, {}, 'DELETE'); navigate('/admin/orders'); }
    catch (e) { setMsg({ error: errorText(e), ok: '' }); setBusy(false); }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link to="/admin/orders" className="text-brand font-semibold">← সব অর্ডার</Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-display font-bold text-3xl m-0">{o.order_no}</h1>
        <PayBadge status={o.payment_status} />
        <span className="text-muted">ডেলিভারি: {DELIVERY[o.delivery_status]}</span>
      </div>
      <Msg {...msg} />

      <dl className={`${card} m-0 grid gap-x-6 gap-y-2 sm:grid-cols-2 text-[15px]`}>
        {([['ইমেইল', o.email], ['WhatsApp', `+${o.whatsapp}`], ['নাম', o.customer_name ?? '—'], ['মোট', taka(o.total)],
          ['অর্ডারের সময়', when(o.created_at)], ['টাকা এসেছে', when(o.paid_at)], ['পদ্ধতি', o.payment_method ?? '—'], ['Transaction', o.gateway_transaction_id ?? '—']] as [string, string][])
          .map(([k, v]) => <div key={k} className="flex justify-between gap-3"><dt className="text-muted">{k}</dt><dd className="m-0 font-semibold text-right break-all">{v}</dd></div>)}
      </dl>

      <div className={card}>
        <h2 className="font-display font-semibold text-xl m-0 mb-2">প্রোডাক্ট</h2>
        {data.items.map((i) => <div key={i.id} className="flex justify-between gap-3"><span>{i.product_name} ({i.plan_label})</span><span className="font-semibold">{taka(i.unit_price)}</span></div>)}
      </div>

      {o.payment_status === 'paid' && (
        <div className={`${card} flex flex-col gap-3`}>
          <h2 className="font-display font-semibold text-xl m-0">ডেলিভারি</h2>
          <label className="flex flex-col gap-1.5 font-semibold text-[15px]">ক্রেতাকে যা পাঠাবেন (কী, অ্যাকাউন্টের তথ্য, নির্দেশনা)
            <textarea rows={4} value={text} onChange={(e) => setPayload(e.target.value)} className="p-3 border border-stone-400 rounded-lg text-base font-normal" /></label>
          <div className="flex flex-wrap gap-2">
            <a href={`https://wa.me/${o.whatsapp}?text=${encodeURIComponent(waText)}`} target="_blank" rel="noreferrer" className={`${btnPlain} flex items-center`}>WhatsApp-এ পাঠান</a>
            {o.delivery_status === 'waiting' && <button type="button" disabled={busy} onClick={() => act('deliver', { payload: text }, 'ডেলিভার্ড হিসেবে চিহ্নিত হয়েছে।')} className={btnPrimary}>ডেলিভার্ড চিহ্নিত করুন</button>}
            <button type="button" disabled={busy} onClick={() => { if (window.confirm('অর্ডারটি রিফান্ড হিসেবে চিহ্নিত হবে। টাকা আপনাকে নিজে ফেরত পাঠাতে হবে। এগোবেন?')) act('refund', {}, 'রিফান্ড হিসেবে চিহ্নিত হয়েছে।'); }} className={btnPlain}>রিফান্ড চিহ্নিত করুন</button>
          </div>
        </div>
      )}

      {o.payment_status === 'pending' && (
        <div className={`${card} flex flex-col gap-2 items-start`}>
          <p className="m-0">BD Pay এখনো এই পেমেন্ট নিশ্চিত করেনি, অথবা টাকার অঙ্ক মেলেনি। নিচের নোট দেখুন।</p>
          <button type="button" disabled={busy} onClick={() => act('recheck', {}, 'আবার যাচাই করা হয়েছে।')} className={btnPrimary}>BD Pay-তে আবার যাচাই করুন</button>
        </div>
      )}

      <div className={`${card} flex flex-col gap-2 items-start`}>
        <label className="w-full flex flex-col gap-1.5 font-semibold text-[15px]">নোট (শুধু অ্যাডমিন দেখে)
          <textarea rows={2} value={note ?? o.admin_note ?? ''} onChange={(e) => setNote(e.target.value)} className="p-3 border border-stone-400 rounded-lg text-base font-normal" /></label>
        <button type="button" disabled={busy || note === null} onClick={() => act('note', { note }, 'নোট সেভ হয়েছে।')} className={btnPlain}>নোট সেভ করুন</button>
      </div>

      {isAdmin && (
        <form key={`${o.email}-${o.whatsapp}-${o.customer_name}`} onSubmit={(e) => { e.preventDefault(); saveCustomer(e.currentTarget); }} className={`${card} flex flex-col gap-3`}>
          <h2 className="font-display font-semibold text-xl m-0">ক্রেতার তথ্য সম্পাদনা</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="ইমেইল"><input name="email" type="email" required defaultValue={o.email} className={inputCls} /></Field>
            <Field label="WhatsApp"><input name="whatsapp" required defaultValue={`+${o.whatsapp}`} className={inputCls} /></Field>
            <Field label="নাম"><input name="customer_name" defaultValue={o.customer_name ?? ''} className={inputCls} /></Field>
          </div>
          <p className="m-0 text-sm text-muted">টাকার অঙ্ক ও পেমেন্টের অবস্থা এখান থেকে বদলায় না।</p>
          <div className="flex flex-wrap justify-between gap-2">
            <button type="submit" disabled={busy} className={btnPrimary}>তথ্য সেভ করুন</button>
            <button type="button" disabled={busy} onClick={removeOrder} className={`${btnPlain} text-red-800`}>অর্ডার মুছুন</button>
          </div>
        </form>
      )}

      {data.events.length > 0 && (
        <div className={card}>
          <h2 className="font-display font-semibold text-xl m-0 mb-2">পেমেন্টের ইতিহাস</h2>
          <ul className="m-0 pl-5 text-[15px] leading-relaxed">{data.events.map((e, i) => <li key={i}>{when(e.created_at)}: {e.gateway_status} ({e.source})</li>)}</ul>
        </div>
      )}
    </div>
  );
}
