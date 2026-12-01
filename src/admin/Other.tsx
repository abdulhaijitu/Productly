import { useEffect, useState } from 'react';
import { api, errorText } from '../api';
import { btnPlain, btnPrimary, card, Check, Field, inputCls, Msg, useLoad, when } from './Admin';

// ---------- ক্যাটাগরি ----------

interface Cat { id: string; name: string; name_en: string | null; slug: string; sort_order: number; is_active: number; product_count: number }

export function Categories() {
  const { data, error, reload } = useLoad<{ categories: Cat[] }>('/api/admin/categories');
  const [msg, setMsg] = useState('');
  async function run(fn: () => Promise<unknown>) { setMsg(''); try { await fn(); reload(); } catch (e) { setMsg(errorText(e)); } }
  const read = (form: HTMLFormElement) => { const f = new FormData(form); return { name: f.get('name'), name_en: f.get('name_en'), slug: f.get('slug'), sort_order: Number(f.get('sort_order')), is_active: f.get('is_active') === 'on' }; };

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">ক্যাটাগরি</h1>
      <Msg error={error || msg} />
      <div className={`${card} flex flex-col gap-4`}>
        {data?.categories.map((c) => (
          <form key={`${c.id}-${c.name}-${c.name_en}-${c.sort_order}-${c.is_active}`} onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; run(() => api(`/api/admin/categories/${c.id}`, read(form), 'PATCH')); }}
            className="grid gap-3 sm:grid-cols-[1.2fr_1.2fr_1fr_0.5fr_auto_auto_auto] items-end border-b border-line pb-4">
            <Field label="নাম (বাংলা)" hint={`${c.product_count.toLocaleString('bn-BD')}টি প্রোডাক্ট`}><input name="name" defaultValue={c.name} className={inputCls} /></Field>
            <Field label="নাম (English)" hint="খালি রাখলে বাংলা নামই দেখাবে"><input name="name_en" defaultValue={c.name_en ?? ''} className={inputCls} /></Field>
            <Field label="Slug (ইংরেজিতে)"><input name="slug" defaultValue={c.slug} className={inputCls} /></Field>
            <Field label="ক্রম"><input name="sort_order" type="number" defaultValue={c.sort_order} className={inputCls} /></Field>
            <label className="flex items-center gap-2 min-h-11 font-semibold text-[15px]"><input name="is_active" type="checkbox" defaultChecked={!!c.is_active} className="w-5 h-5" />চালু</label>
            <button type="submit" className={btnPlain}>সেভ</button>
            <button type="button" disabled={c.product_count > 0} title={c.product_count > 0 ? 'প্রোডাক্ট থাকলে মোছা যায় না' : undefined}
              onClick={() => { if (window.confirm('ক্যাটাগরিটি মুছবেন?')) run(() => api(`/api/admin/categories/${c.id}`, {}, 'DELETE')); }} className={btnPlain}>মুছুন</button>
          </form>
        ))}
        <form onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; run(async () => { await api('/api/admin/categories', { ...read(form), is_active: true }); form.reset(); }); }}
          className="grid gap-3 sm:grid-cols-[1fr_1fr_1fr_0.5fr_auto] items-end">
          <Field label="নতুন ক্যাটাগরি (বাংলা)"><input name="name" className={inputCls} /></Field>
          <Field label="নাম (English)"><input name="name_en" className={inputCls} /></Field>
          <Field label="Slug (ইংরেজিতে)"><input name="slug" placeholder="ai-tools" className={inputCls} /></Field>
          <Field label="ক্রম"><input name="sort_order" type="number" defaultValue={10} className={inputCls} /></Field>
          <button type="submit" className={btnPrimary}>+ যোগ করুন</button>
        </form>
      </div>
    </div>
  );
}

// ---------- সেটিংস ----------

export function Settings() {
  const { data, error } = useLoad<{ settings: Record<string, any> }>('/api/admin/settings');
  const [s, setS] = useState<Record<string, any> | null>(null);
  const [msg, setMsg] = useState({ error: '', ok: '' });
  useEffect(() => { if (data) setS(data.settings); }, [data]);
  if (error) return <Msg error={error} />;
  if (!s) return <p className="text-muted">লোড হচ্ছে…</p>;
  const set = (k: string, v: unknown) => setS({ ...s, [k]: v });

  async function save() {
    setMsg({ error: '', ok: '' });
    try { await api('/api/admin/settings', s, 'PUT'); setMsg({ error: '', ok: 'সেভ হয়েছে। সাইটে সাথে সাথেই বদলে যাবে।' }); }
    catch (e) { setMsg({ error: errorText(e), ok: '' }); }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">সেটিংস</h1>
      <div className={`${card} grid gap-4`}>
        <Field label="সাইটের নাম"><input className={inputCls} value={s['site.name'] ?? ''} onChange={(e) => set('site.name', e.target.value)} /></Field>
        <Field label="WhatsApp নম্বর" hint="সাইটের সব WhatsApp বাটন এই নম্বরে যায়। 01XXXXXXXXX বা 8801XXXXXXXXX।"><input className={inputCls} value={s['site.whatsapp'] ?? ''} onChange={(e) => set('site.whatsapp', e.target.value)} /></Field>
        <Field label="হোমপেজের শিরোনাম (English)"><input className={inputCls} value={s['hero.title_en'] ?? ''} onChange={(e) => set('hero.title_en', e.target.value)} /></Field>
        <Field label="শিরোনামের নিচের লাইন (English)"><input className={inputCls} value={s['hero.subtitle_en'] ?? ''} onChange={(e) => set('hero.subtitle_en', e.target.value)} /></Field>
        <Field label="হোমপেজের শিরোনাম (বাংলা)"><input className={inputCls} value={s['hero.title'] ?? ''} onChange={(e) => set('hero.title', e.target.value)} /></Field>
        <Field label="শিরোনামের নিচের লাইন (বাংলা)"><input className={inputCls} value={s['hero.subtitle'] ?? ''} onChange={(e) => set('hero.subtitle', e.target.value)} /></Field>
        <Check label="BD Pay পেমেন্ট চালু" checked={s['payment.bdpay_enabled'] === true} onChange={(v) => set('payment.bdpay_enabled', v)} />
        <Field label="কী রিজার্ভ রাখার সময় (মিনিট)" hint="ক্রেতা পেমেন্ট শুরু করলে একটা কী এতক্ষণ তার জন্য ধরে রাখা হয়।"><input type="number" min={5} max={1440} className={inputCls} value={s['stock.reserve_minutes'] ?? 30} onChange={(e) => set('stock.reserve_minutes', Number(e.target.value))} /></Field>
        <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={save} className={btnPrimary}>সেভ করুন</button><Msg {...msg} /></div>
      </div>
      <p className="text-muted text-[15px] m-0">BD Pay-এর API key এখানে রাখা হয় না; ওটা Cloudflare-এ Secret হিসেবে থাকে।</p>
    </div>
  );
}

// ---------- নীতি ও FAQ ----------

interface Page { slug: string; title: string; title_en: string | null; body: string; body_en: string; is_active: number; updated_at: string }

export function Pages() {
  const { data, error, reload } = useLoad<{ pages: Page[] }>('/api/admin/pages');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">নীতি ও FAQ</h1>
      <p className="text-muted m-0">চালু করা পেজগুলোর লিংক সাইটের ফুটারে দেখায়। ফাঁকা লাইন দিয়ে অনুচ্ছেদ আলাদা করুন; লাইনের শুরুতে "# " দিলে শিরোনাম হয়।</p>
      <Msg error={error} />
      {data?.pages.map((p) => <PageForm key={p.slug} page={p} onSaved={reload} />)}
    </div>
  );
}

function PageForm({ page, onSaved }: { page: Page; onSaved: () => void }) {
  const [p, setP] = useState(page);
  const [msg, setMsg] = useState({ error: '', ok: '' });
  async function save() {
    setMsg({ error: '', ok: '' });
    try { await api(`/api/admin/pages/${p.slug}`, { title: p.title, title_en: p.title_en, body: p.body, body_en: p.body_en, is_active: !!p.is_active }, 'PUT'); setMsg({ error: '', ok: 'সেভ হয়েছে।' }); onSaved(); }
    catch (e) { setMsg({ error: errorText(e), ok: '' }); }
  }
  return (
    <div className={`${card} flex flex-col gap-3`}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="শিরোনাম (বাংলা)" hint={`ঠিকানা: /page/${p.slug}`}><input className={inputCls} value={p.title} onChange={(e) => setP({ ...p, title: e.target.value })} /></Field>
        <Field label="শিরোনাম (English)"><input className={inputCls} value={p.title_en ?? ''} onChange={(e) => setP({ ...p, title_en: e.target.value })} /></Field>
        <Field label="লেখা (বাংলা)"><textarea rows={12} className="p-3 border border-stone-400 rounded-lg text-base font-normal" value={p.body} onChange={(e) => setP({ ...p, body: e.target.value })} /></Field>
        <Field label="লেখা (English)"><textarea rows={12} className="p-3 border border-stone-400 rounded-lg text-base font-normal" value={p.body_en} onChange={(e) => setP({ ...p, body_en: e.target.value })} /></Field>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Check label="সাইটে চালু" checked={!!p.is_active} onChange={(v) => setP({ ...p, is_active: v ? 1 : 0 })} />
        <button type="button" onClick={save} className={btnPrimary}>সেভ করুন</button><Msg {...msg} />
      </div>
    </div>
  );
}

// ---------- অ্যাক্টিভিটি লগ ----------

export function Audit() {
  const { data, error } = useLoad<{ log: { admin_email: string; action: string; entity_id: string | null; detail: string | null; created_at: string }[] }>('/api/admin/audit');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">অ্যাক্টিভিটি লগ</h1>
      <Msg error={error} />
      {data && data.log.length === 0 && <p className="text-muted">এখনো কোনো পরিবর্তন হয়নি।</p>}
      {data && data.log.length > 0 && (
        <div className="overflow-x-auto bg-white border border-line rounded-2xl">
          <table className="w-full text-[15px] border-collapse">
            <thead><tr className="text-left text-muted border-b border-line">{['সময়', 'কে', 'কাজ', 'বিস্তারিত'].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>{data.log.map((l, i) => (
              <tr key={i} className="border-b border-line last:border-0 align-top">
                <td className="px-4 py-3 whitespace-nowrap">{when(l.created_at)}</td><td className="px-4 py-3">{l.admin_email}</td>
                <td className="px-4 py-3 font-mono text-sm">{l.action}</td><td className="px-4 py-3 font-mono text-sm break-all">{l.detail ?? ''}</td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- কুপন ----------

interface Coupon { id: string; code: string; kind: 'percent' | 'fixed'; amount: number; min_order: number; max_uses: number | null; used_count: number; expires_at: string | null; is_active: number }

export function Coupons() {
  const { data, error, reload } = useLoad<{ coupons: Coupon[] }>('/api/admin/coupons');
  const [msg, setMsg] = useState('');
  async function run(fn: () => Promise<unknown>) { setMsg(''); try { await fn(); reload(); } catch (e) { setMsg(errorText(e)); } }
  const n = (v: number) => v.toLocaleString('bn-BD');
  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">কুপন</h1>
      <Msg error={error || msg} />
      <form onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = Object.fromEntries(new FormData(form)); run(async () => { await api('/api/admin/coupons', f); form.reset(); }); }}
        className={`${card} grid gap-3 sm:grid-cols-3 items-end`}>
        <Field label="কোড" hint="ইংরেজি অক্ষর ও সংখ্যা"><input name="code" placeholder="EID20" className={`${inputCls} uppercase`} /></Field>
        <Field label="ধরন"><select name="kind" className={inputCls}><option value="percent">শতাংশ (%)</option><option value="fixed">নির্দিষ্ট টাকা (৳)</option></select></Field>
        <Field label="ছাড়" hint="শতাংশ হলে ১-১০০, নাহলে টাকার অঙ্ক"><input name="amount" type="number" min="1" className={inputCls} /></Field>
        <Field label="ন্যূনতম অর্ডার (৳)" hint="ঐচ্ছিক"><input name="min_order" type="number" min="0" className={inputCls} /></Field>
        <Field label="সর্বোচ্চ কতবার" hint="খালি = সীমাহীন"><input name="max_uses" type="number" min="1" className={inputCls} /></Field>
        <Field label="শেষ তারিখ" hint="খালি = মেয়াদ নেই"><input name="expires_at" type="date" className={inputCls} /></Field>
        <button type="submit" className={btnPrimary}>+ কুপন যোগ করুন</button>
      </form>
      {data && data.coupons.length === 0 && <p className="text-muted">এখনো কোনো কুপন নেই।</p>}
      {data && data.coupons.length > 0 && (
        <div className="overflow-x-auto bg-white border border-line rounded-2xl">
          <table className="w-full text-[15px] border-collapse">
            <thead><tr className="text-left text-muted border-b border-line">{['কোড', 'ছাড়', 'ব্যবহার', 'শেষ তারিখ', 'অবস্থা', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}</tr></thead>
            <tbody>{data.coupons.map((c) => (
              <tr key={c.id} className="border-b border-line last:border-0">
                <td className="px-4 py-3 font-mono font-semibold">{c.code}</td>
                <td className="px-4 py-3 whitespace-nowrap">{c.kind === 'percent' ? `${n(c.amount)}%` : `৳ ${n(c.amount / 100)}`}{c.min_order ? ` (ন্যূনতম ৳ ${n(c.min_order / 100)})` : ''}</td>
                <td className="px-4 py-3 whitespace-nowrap">{n(c.used_count)}{c.max_uses != null ? ` / ${n(c.max_uses)}` : ''}</td>
                <td className="px-4 py-3 whitespace-nowrap">{c.expires_at ? when(c.expires_at) : '—'}</td>
                <td className="px-4 py-3 whitespace-nowrap">{c.is_active ? <span className="text-green-800 font-semibold">চালু</span> : <span className="text-muted">বন্ধ</span>}</td>
                <td className="px-4 py-3 whitespace-nowrap flex gap-2">
                  <button type="button" onClick={() => run(() => api(`/api/admin/coupons/${c.id}`, { is_active: !c.is_active }, 'PATCH'))} className={btnPlain}>{c.is_active ? 'বন্ধ করুন' : 'চালু করুন'}</button>
                  <button type="button" onClick={() => { if (window.confirm('কুপনটি মুছবেন?')) run(() => api(`/api/admin/coupons/${c.id}`, {}, 'DELETE')); }} className={btnPlain}>মুছুন</button>
                </td>
              </tr>))}</tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ---------- অ্যাডমিন ও স্টাফ ----------

interface AdminRow { id: string; email: string; name: string | null; role: 'admin' | 'staff'; is_active: number; has_password: number }

export function Users() {
  const { data, error, reload } = useLoad<{ users: AdminRow[]; me: string }>('/api/admin/users');
  const [msg, setMsg] = useState('');
  const [link, setLink] = useState<{ email: string; url: string } | null>(null);
  async function run(fn: () => Promise<unknown>) { setMsg(''); try { await fn(); reload(); } catch (e) { setMsg(errorText(e)); } }
  const show = (email: string, token: string) => setLink({ email, url: `${window.location.origin}/admin/setup?token=${token}` });

  return (
    <div className="flex flex-col gap-4">
      <h1 className="font-display font-bold text-3xl m-0">অ্যাডমিন ও স্টাফ</h1>
      <p className="text-muted m-0">অ্যাডমিন সব করতে পারে। স্টাফ শুধু অর্ডার দেখে ও ডেলিভারি দেয়।</p>
      <Msg error={error || msg} />
      {link && (
        <div role="status" className={`${card} flex flex-col gap-2 border-brand`}>
          <strong>{link.email}-এর জন্য সেটআপ লিংক</strong>
          <p className="m-0 text-[15px]">এই লিংকটা শুধু ওই ব্যক্তিকে দিন। একবারই কাজ করে, মেয়াদ ২৪ ঘণ্টা, আর এই পেজ ছাড়লে আর দেখা যাবে না।</p>
          <input readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} aria-label="সেটআপ লিংক" className={`${inputCls} font-mono text-sm`} />
        </div>
      )}
      <div className="overflow-x-auto bg-white border border-line rounded-2xl">
        <table className="w-full text-[15px] border-collapse">
          <thead><tr className="text-left text-muted border-b border-line">{['ইমেইল', 'রোল', 'অবস্থা', ''].map((h) => <th key={h} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
          <tbody>{data?.users.map((u) => (
            <tr key={u.id} className="border-b border-line last:border-0">
              <td className="px-4 py-3">{u.email}{u.id === data.me ? ' (আপনি)' : ''}{u.name ? <div className="text-sm text-muted">{u.name}</div> : null}</td>
              <td className="px-4 py-3">{u.role === 'admin' ? 'অ্যাডমিন' : 'স্টাফ'}</td>
              <td className="px-4 py-3 whitespace-nowrap">{!u.is_active ? <span className="text-muted">বন্ধ</span> : u.has_password ? <span className="text-green-800 font-semibold">চালু</span> : <span className="text-amber-800 font-semibold">পাসওয়ার্ড ঠিক করেনি</span>}</td>
              <td className="px-4 py-3"><div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => run(async () => { const r = await api<{ setup_token: string }>(`/api/admin/users/${u.id}/setup-link`, {}); show(u.email, r.setup_token); })} className={btnPlain}>পাসওয়ার্ড রিসেট লিংক</button>
                {u.id !== data.me && <button type="button" onClick={() => run(() => api(`/api/admin/users/${u.id}`, { role: u.role === 'admin' ? 'staff' : 'admin', is_active: !!u.is_active }, 'PATCH'))} className={btnPlain}>{u.role === 'admin' ? 'স্টাফ করুন' : 'অ্যাডমিন করুন'}</button>}
                {u.id !== data.me && <button type="button" onClick={() => run(() => api(`/api/admin/users/${u.id}`, { role: u.role, is_active: !u.is_active }, 'PATCH'))} className={btnPlain}>{u.is_active ? 'বন্ধ করুন' : 'চালু করুন'}</button>}
              </div></td>
            </tr>))}</tbody>
        </table>
      </div>
      <form onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; const f = Object.fromEntries(new FormData(form)); run(async () => { const r = await api<{ setup_token: string }>('/api/admin/users', f); show(String(f.email), r.setup_token); form.reset(); }); }}
        className={`${card} grid gap-3 sm:grid-cols-[1.4fr_1fr_0.8fr_auto] items-end`}>
        <Field label="নতুন ব্যক্তির ইমেইল"><input name="email" type="email" required className={inputCls} /></Field>
        <Field label="নাম"><input name="name" className={inputCls} /></Field>
        <Field label="রোল"><select name="role" className={inputCls}><option value="staff">স্টাফ</option><option value="admin">অ্যাডমিন</option></select></Field>
        <button type="submit" className={btnPrimary}>+ যোগ করুন</button>
      </form>
    </div>
  );
}
