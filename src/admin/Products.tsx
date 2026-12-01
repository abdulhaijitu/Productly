import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, errorText, taka } from '../api';
import { btnPlain, btnPrimary, card, Check, Field, inputCls, Msg, useLoad, when } from './Admin';

const areaCls = 'p-3 border border-stone-400 rounded-lg text-base font-normal';

/** ছবি ব্রাউজারেই ছোট করে (সর্বোচ্চ ১০০০px) WebP বানিয়ে আপলোড করে; বড় ফাইলও তাই হালকা হয়ে ওঠে। */
async function uploadImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/webp', 0.85));
  if (!blob) throw new Error('bad_image');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const r = await api<{ url: string }>('/api/admin/upload', { content_type: blob.type, data: btoa(bin) });
  return r.url;
}

const STOCK: Record<string, string> = { unlimited: 'সীমাহীন', manual: 'হাতে চালু/বন্ধ', keys: 'কী-স্টক' };

const LICENSE: Record<string, string> = { official: 'অফিশিয়াল', shared: 'শেয়ার্ড অ্যাকাউন্ট', own_email: 'ক্রেতার নিজের ইমেইলে' };
/** সার্ভারের slugify-এর মতোই: শুধু ইংরেজি ছোট হাতের অক্ষর, সংখ্যা আর হাইফেন থাকে। */
const slugify = (v: string) => v.trim().slice(0, 80).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

interface Row { id: string; name: string; slug: string; summary: string | null; image_key: string | null; license_type: string; updated_at: string | null; is_active: number; is_featured: number; stock_mode: string; manual_in_stock: number; category_name: string; plan_count: number; min_price: number | null; max_price: number | null; free_keys: number }

export function Products() {
  const { data, error } = useLoad<{ products: Row[] }>('/api/admin/products');
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display font-bold text-3xl m-0">প্রোডাক্ট</h1>
        <Link to="/admin/products/new" className={`${btnPrimary} flex items-center`}>+ নতুন প্রোডাক্ট</Link>
      </div>
      <Msg error={error} />
      {data && data.products.length === 0 && <p className="text-muted">এখনো কোনো প্রোডাক্ট নেই। "নতুন প্রোডাক্ট" চেপে প্রথমটা যোগ করুন।</p>}
      {data && data.products.length > 0 && (
        <div className="overflow-x-auto bg-white border border-line rounded-2xl">
          <table className="w-full text-[15px] border-collapse">
            <thead><tr className="text-left text-muted border-b border-line">
              {['প্রোডাক্ট', 'ক্যাটাগরি', 'দাম', 'স্টক', 'অবস্থা', 'শেষ বদল'].map((h) => <th key={h} className="px-4 py-3 font-semibold whitespace-nowrap">{h}</th>)}
            </tr></thead>
            <tbody>
              {data.products.map((p) => (
                <tr key={p.id} className="border-b border-line last:border-0 align-top">
                  <td className="px-4 py-3 min-w-72">
                    <Link to={`/admin/products/${p.id}`} className="flex gap-3">
                      {p.image_key
                        ? <img src={p.image_key} alt="" loading="lazy" className="flex-none h-14 w-14 object-cover rounded-lg border border-line bg-ground" />
                        : <span aria-hidden="true" className="flex-none h-14 w-14 rounded-lg bg-orange-100 border border-orange-200 flex items-center justify-center text-brand-ink font-display font-bold text-2xl">{p.name.charAt(0)}</span>}
                      <span className="min-w-0 flex flex-col gap-0.5">
                        <span className="text-brand font-semibold">{p.name}</span>
                        <span className="text-[13px] text-muted font-mono break-all">/p/{p.slug}</span>
                        {p.summary && <span className="text-sm text-muted line-clamp-2">{p.summary}</span>}
                      </span>
                    </Link>
                  </td>
                  <td className="px-4 py-3">{p.category_name}{LICENSE[p.license_type] && <div className="text-sm text-muted">{LICENSE[p.license_type]}</div>}</td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    {p.min_price
                      ? <>{taka(p.min_price)}{p.max_price && p.max_price > p.min_price ? ` – ${taka(p.max_price)}` : ''}<div className="text-sm text-muted">{p.plan_count.toLocaleString('bn-BD')}টি প্ল্যান</div></>
                      : <span className="text-red-800 font-semibold">প্ল্যান নেই</span>}
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">{p.stock_mode === 'keys' ? `${p.free_keys.toLocaleString('bn-BD')}টি কী` : p.stock_mode === 'manual' ? (p.manual_in_stock ? 'আছে' : 'শেষ') : 'সীমাহীন'}<div className="text-sm text-muted">{STOCK[p.stock_mode]}</div></td>
                  <td className="px-4 py-3 whitespace-nowrap">{p.is_active ? <span className="text-green-800 font-semibold">চালু</span> : <span className="text-muted">বন্ধ</span>}{p.is_featured ? <div className="text-sm text-muted">ফিচার্ড</div> : null}</td>
                  <td className="px-4 py-3 whitespace-nowrap text-sm text-muted">{when(p.updated_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

interface Plan { id: string; label: string; label_en: string | null; price: number; compare_price: number | null; sort_order: number; is_active: number; free_keys: number; sold_keys: number }
interface Form { name: string; slug: string; category_id: string; summary: string; description: string; features: string; summary_en: string; description_en: string; features_en: string; delivery_note_en: string; image_key: string; license_type: string; delivery_note: string; stock_mode: string; manual_in_stock: boolean; is_featured: boolean; is_active: boolean; sort_order: number }

const EMPTY: Form = { name: '', slug: '', category_id: '', summary: '', description: '', features: '', summary_en: '', description_en: '', features_en: '', delivery_note_en: '', image_key: '', license_type: 'unspecified', delivery_note: '', stock_mode: 'manual', manual_in_stock: true, is_featured: false, is_active: false, sort_order: 0 };

export function ProductEditor() {
  const { id } = useParams();
  const isNew = id === 'new';
  const navigate = useNavigate();
  const cats = useLoad<{ categories: { id: string; name: string }[] }>('/api/admin/categories');
  const [form, setForm] = useState<Form | null>(isNew ? EMPTY : null);
  const [plans, setPlans] = useState<Plan[]>([]);
  const [msg, setMsg] = useState({ error: '', ok: '' });
  const [busy, setBusy] = useState(false);

  const load = () => {
    if (isNew) return;
    api<{ product: Record<string, any>; plans: Plan[] }>(`/api/admin/products/${id}`).then(({ product: p, plans }) => {
      setForm({ name: p.name, slug: p.slug, category_id: p.category_id, summary: p.summary ?? '', description: p.description ?? '', features: (p.features as string[]).join('\n'),
        summary_en: p.summary_en ?? '', description_en: p.description_en ?? '', features_en: ((p.features_en ?? []) as string[]).join('\n'), delivery_note_en: p.delivery_note_en ?? '',
        image_key: p.image_key ?? '', license_type: p.license_type, delivery_note: p.delivery_note ?? '', stock_mode: p.stock_mode, manual_in_stock: !!p.manual_in_stock,
        is_featured: !!p.is_featured, is_active: !!p.is_active, sort_order: p.sort_order });
      setPlans(plans);
    }).catch((e) => setMsg({ error: errorText(e), ok: '' }));
  };
  useEffect(load, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form) return msg.error ? <Msg error={msg.error} /> : <p className="text-muted">লোড হচ্ছে…</p>;
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm({ ...form, [k]: v });

  async function save() {
    if (!form) return;
    setBusy(true); setMsg({ error: '', ok: '' });
    const lines = (v: string) => v.split('\n').map((f) => f.trim()).filter(Boolean);
    const payload = { ...form, features: lines(form.features), features_en: lines(form.features_en) };
    try {
      if (isNew) { const r = await api<{ id: string }>('/api/admin/products', payload); navigate(`/admin/products/${r.id}`); }
      else { await api(`/api/admin/products/${id}`, payload, 'PATCH'); setMsg({ error: '', ok: 'সেভ হয়েছে।' }); }
    } catch (e) { setMsg({ error: errorText(e), ok: '' }); }
    setBusy(false);
  }

  async function remove() {
    if (!window.confirm('প্রোডাক্টটি স্থায়ীভাবে মুছে যাবে। এগোবেন?')) return;
    try { await api(`/api/admin/products/${id}`, {}, 'DELETE'); navigate('/admin/products'); }
    catch (e) { setMsg({ error: errorText(e), ok: '' }); }
  }

  return (
    <div className="flex flex-col gap-4">
      <Link to="/admin/products" className="text-brand font-semibold">← সব প্রোডাক্ট</Link>
      <h1 className="font-display font-bold text-3xl m-0">{isNew ? 'নতুন প্রোডাক্ট' : form.name}</h1>

      <div className={`${card} grid gap-4 sm:grid-cols-2`}>
        <Field label="নাম"><input className={inputCls} value={form.name} onChange={(e) => set('name', e.target.value)} /></Field>
        <Field label="ক্যাটাগরি">
          <select className={inputCls} value={form.category_id} onChange={(e) => set('category_id', e.target.value)}>
            <option value="">বাছুন</option>
            {cats.data?.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></Field>
        {isNew && <Field label="Slug (ঠিকানার অংশ)" hint="নাম থেকে নিজে তৈরি হয়; চাইলে বদলাতে পারেন। একই slug আগে থাকলে শেষে সংখ্যা বসে। তৈরির পরে বদলানো যায় না।">
          <input className={inputCls} value={form.slug || slugify(form.name)} placeholder="নিজে থেকে তৈরি হবে" onChange={(e) => set('slug', e.target.value)} /></Field>}
        <div className="sm:col-span-2 flex flex-col gap-2">
          <Field label="ছবি" hint="ছবি আপলোড করুন (নিজে থেকে ছোট হয়ে যায়), অথবা https:// দিয়ে শুরু হওয়া লিংক বসান। খালি রাখলে নামের প্রথম অক্ষর দেখাবে।">
            <input className={inputCls} value={form.image_key} onChange={(e) => set('image_key', e.target.value)} placeholder="https://…" /></Field>
          <div className="flex flex-wrap items-center gap-3">
            <label className={`${btnPlain} flex items-center`}>ছবি আপলোড
              <input type="file" accept="image/*" className="sr-only" onChange={async (e) => {
                const file = e.target.files?.[0]; e.target.value = '';
                if (!file) return;
                setMsg({ error: '', ok: '' });
                try { set('image_key', await uploadImage(file)); setMsg({ error: '', ok: 'ছবি উঠেছে। সেভ করতে ভুলবেন না।' }); }
                catch (err) { setMsg({ error: errorText(err), ok: '' }); }
              }} /></label>
            {form.image_key && <img src={form.image_key} alt="" className="h-16 w-24 object-cover rounded-lg border border-line" />}
          </div>
        </div>
        <div className="sm:col-span-2"><Field label="সংক্ষিপ্ত বর্ণনা (বাংলা)"><input className={inputCls} value={form.summary} onChange={(e) => set('summary', e.target.value)} /></Field></div>
        <div className="sm:col-span-2"><Field label="সংক্ষিপ্ত বর্ণনা (English)" hint="ইংরেজি ঘর খালি রাখলে ইংরেজি পাতায় বাংলাটাই দেখাবে।"><input className={inputCls} value={form.summary_en} onChange={(e) => set('summary_en', e.target.value)} /></Field></div>
        <Field label="যা পাবেন (বাংলা)" hint="প্রতি লাইনে একটা ফিচার।"><textarea rows={4} className={areaCls} value={form.features} onChange={(e) => set('features', e.target.value)} /></Field>
        <Field label="যা পাবেন (English)" hint="One feature per line."><textarea rows={4} className={areaCls} value={form.features_en} onChange={(e) => set('features_en', e.target.value)} /></Field>
        <Field label="বিস্তারিত (বাংলা)"><textarea rows={4} className={areaCls} value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
        <Field label="বিস্তারিত (English)"><textarea rows={4} className={areaCls} value={form.description_en} onChange={(e) => set('description_en', e.target.value)} /></Field>
        <Field label="লাইসেন্সের ধরন">
          <select className={inputCls} value={form.license_type} onChange={(e) => set('license_type', e.target.value)}>
            <option value="unspecified">দেখাবে না</option><option value="official">অফিশিয়াল</option><option value="shared">শেয়ার্ড অ্যাকাউন্ট</option><option value="own_email">ক্রেতার নিজের ইমেইলে</option>
          </select></Field>
        <Field label="ডেলিভারির কথা (বাংলা)" hint='যেমন "WhatsApp ও ইমেইল, ৩০ মিনিটে"'><input className={inputCls} value={form.delivery_note} onChange={(e) => set('delivery_note', e.target.value)} /></Field>
        <Field label="ডেলিভারির কথা (English)"><input className={inputCls} value={form.delivery_note_en} onChange={(e) => set('delivery_note_en', e.target.value)} /></Field>
        <Field label="স্টকের ধরন" hint="কী-স্টক: প্রতি বিক্রিতে আপলোড করা একটা কী খরচ হয়।">
          <select className={inputCls} value={form.stock_mode} onChange={(e) => set('stock_mode', e.target.value)}>
            {Object.entries(STOCK).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select></Field>
        <Field label="সাজানোর ক্রম" hint="ছোট সংখ্যা আগে।"><input type="number" className={inputCls} value={form.sort_order} onChange={(e) => set('sort_order', Number(e.target.value))} /></Field>
        <div className="sm:col-span-2 flex flex-wrap gap-x-6">
          <Check label="সাইটে চালু" checked={form.is_active} onChange={(v) => set('is_active', v)} />
          <Check label="ফিচার্ড (আগে দেখায়)" checked={form.is_featured} onChange={(v) => set('is_featured', v)} />
          {form.stock_mode === 'manual' && <Check label="স্টকে আছে" checked={form.manual_in_stock} onChange={(v) => set('manual_in_stock', v)} />}
        </div>
        <div className="sm:col-span-2 flex flex-wrap items-center gap-3">
          <button type="button" disabled={busy} onClick={save} className={btnPrimary}>{busy ? 'সেভ হচ্ছে…' : isNew ? 'তৈরি করুন' : 'সেভ করুন'}</button>
          {!isNew && <button type="button" onClick={remove} className={btnPlain}>মুছুন</button>}
          <Msg {...msg} />
        </div>
      </div>

      {isNew ? <p className="text-muted">প্রোডাক্ট তৈরি করার পর দাম (প্ল্যান) যোগ করতে পারবেন। প্ল্যান ছাড়া প্রোডাক্ট সাইটে দেখায় না।</p>
        : <Plans productId={id!} plans={plans} keysMode={form.stock_mode === 'keys'} reload={load} />}
    </div>
  );
}

function Plans({ productId, plans, keysMode, reload }: { productId: string; plans: Plan[]; keysMode: boolean; reload: () => void }) {
  const [error, setError] = useState('');
  const [openKeys, setOpenKeys] = useState<string | null>(null);

  async function run(fn: () => Promise<unknown>) {
    setError('');
    try { await fn(); reload(); } catch (e) { setError(errorText(e)); }
  }
  const read = (form: HTMLFormElement) => { const f = new FormData(form); return { label: f.get('label'), label_en: f.get('label_en'), price: f.get('price'), compare_price: f.get('compare_price'), is_active: f.get('is_active') === 'on' }; };

  return (
    <div className={`${card} flex flex-col gap-4`}>
      <h2 className="font-display font-semibold text-xl m-0">দাম ও প্ল্যান</h2>
      <Msg error={error} />
      {plans.map((pl) => (
        <div key={pl.id} className="border-t border-line pt-4 flex flex-col gap-3">
          <form key={`${pl.id}-${pl.price}-${pl.label}-${pl.label_en}-${pl.is_active}`} onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; run(() => api(`/api/admin/plans/${pl.id}`, read(form), 'PATCH')); }}
            className="grid gap-3 sm:grid-cols-[1fr_1fr_0.8fr_0.8fr_auto_auto_auto] items-end">
            <Field label="নাম (বাংলা)"><input name="label" defaultValue={pl.label} className={inputCls} /></Field>
            <Field label="নাম (English)"><input name="label_en" defaultValue={pl.label_en ?? ''} className={inputCls} /></Field>
            <Field label="দাম (৳)"><input name="price" type="number" min="1" step="1" defaultValue={pl.price / 100} className={inputCls} /></Field>
            <Field label="কাটা দাম (৳)"><input name="compare_price" type="number" min="0" step="1" defaultValue={pl.compare_price ? pl.compare_price / 100 : ''} className={inputCls} /></Field>
            <label className="flex items-center gap-2 min-h-11 font-semibold text-[15px]"><input name="is_active" type="checkbox" defaultChecked={!!pl.is_active} className="w-5 h-5" />চালু</label>
            <button type="submit" className={btnPlain}>সেভ</button>
            <button type="button" onClick={() => { if (window.confirm('প্ল্যানটি মুছবেন?')) run(() => api(`/api/admin/plans/${pl.id}`, {}, 'DELETE')); }} className={btnPlain}>মুছুন</button>
          </form>
          {keysMode && (
            <div className="flex flex-col gap-2 items-start">
              <button type="button" onClick={() => setOpenKeys(openKeys === pl.id ? null : pl.id)} className="min-h-11 text-brand font-semibold cursor-pointer bg-transparent border-0 p-0">
                কী: {pl.free_keys.toLocaleString('bn-BD')}টি বাকি, {pl.sold_keys.toLocaleString('bn-BD')}টি বিক্রি {openKeys === pl.id ? '▲' : '▼'}</button>
              {openKeys === pl.id && <Keys planId={pl.id} onChange={reload} />}
            </div>
          )}
        </div>
      ))}
      <form onSubmit={(e) => { e.preventDefault(); const form = e.currentTarget; run(async () => { await api(`/api/admin/products/${productId}/plans`, { ...read(form), is_active: true }); form.reset(); }); }}
        className="border-t border-line pt-4 grid gap-3 sm:grid-cols-[1fr_1fr_0.8fr_0.8fr_auto] items-end">
        <Field label="নতুন প্ল্যান (বাংলা)"><input name="label" placeholder="১ মাস" className={inputCls} /></Field>
        <Field label="নাম (English)"><input name="label_en" placeholder="1 month" className={inputCls} /></Field>
        <Field label="দাম (৳)"><input name="price" type="number" min="1" step="1" className={inputCls} /></Field>
        <Field label="কাটা দাম (৳)"><input name="compare_price" type="number" min="0" step="1" className={inputCls} /></Field>
        <button type="submit" className={btnPrimary}>+ যোগ করুন</button>
      </form>
    </div>
  );
}

function Keys({ planId, onChange }: { planId: string; onChange: () => void }) {
  const { data, reload } = useLoad<{ keys: { id: string; value: string; status: string }[] }>(`/api/admin/plans/${planId}/keys`);
  const [text, setText] = useState('');
  const [msg, setMsg] = useState({ error: '', ok: '' });
  const STATUS: Record<string, string> = { free: 'বাকি', reserved: 'রিজার্ভ', sold: 'বিক্রি' };

  async function add() {
    try {
      const r = await api<{ added: number; skipped: number }>(`/api/admin/plans/${planId}/keys`, { values: text });
      setMsg({ error: '', ok: `${r.added.toLocaleString('bn-BD')}টি যোগ হয়েছে${r.skipped ? `, ${r.skipped.toLocaleString('bn-BD')}টি আগে থেকেই ছিল` : ''}।` });
      setText(''); reload(); onChange();
    } catch (e) { setMsg({ error: errorText(e), ok: '' }); }
  }
  async function del(id: string) {
    try { await api(`/api/admin/keys/${id}`, {}, 'DELETE'); reload(); onChange(); } catch (e) { setMsg({ error: errorText(e), ok: '' }); }
  }

  return (
    <div className="w-full flex flex-col gap-3 bg-ground border border-line rounded-xl p-4">
      <label className="flex flex-col gap-1.5 font-semibold text-[15px]">নতুন কী যোগ করুন (প্রতি লাইনে একটা)
        <textarea rows={4} value={text} onChange={(e) => setText(e.target.value)} className="p-3 border border-stone-400 rounded-lg text-base font-normal font-mono bg-white" /></label>
      <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={add} className={btnPrimary}>কী যোগ করুন</button><Msg {...msg} /></div>
      {data && data.keys.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col divide-y divide-line bg-white border border-line rounded-lg max-h-72 overflow-y-auto">
          {data.keys.map((k) => (
            <li key={k.id} className="px-3 py-2 flex items-center justify-between gap-3 text-[15px]">
              <span className="font-mono break-all">{k.value}</span>
              <span className="flex-none flex items-center gap-2"><span className="text-muted">{STATUS[k.status]}</span>
                {k.status === 'free' && <button type="button" onClick={() => del(k.id)} className="min-h-11 px-2 text-red-800 font-semibold cursor-pointer bg-transparent border-0">মুছুন</button>}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
