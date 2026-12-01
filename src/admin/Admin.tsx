import { useCallback, useEffect, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Link, NavLink, Route, Routes, useNavigate, useSearchParams } from 'react-router-dom';
import { api, ApiError, errorText, taka } from '../api';
import { OrderDetail, Orders } from './Orders';
import { ProductEditor, Products } from './Products';
import { Audit, Categories, Coupons, Pages, Settings, Users } from './Other';

// ---------- ভাগ করা ছোট অংশ ----------

export const inputCls = 'h-11 px-3 border border-stone-400 rounded-lg text-base bg-white w-full';
export const btnPrimary = 'min-h-11 px-4 rounded-lg bg-brand text-white font-semibold cursor-pointer hover:brightness-95 disabled:opacity-60';
export const btnPlain = 'min-h-11 px-4 rounded-lg bg-white border border-stone-300 font-semibold cursor-pointer hover:border-brand disabled:opacity-60';
export const card = 'bg-white border border-line rounded-2xl p-5';
export const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('bn-BD', { timeZone: 'Asia/Dhaka', dateStyle: 'medium', timeStyle: 'short' }) : '—');

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="flex flex-col gap-1.5 font-semibold text-[15px]">
      {label}
      {children}
      {hint && <span className="font-normal text-sm text-muted">{hint}</span>}
    </label>
  );
}

export function Check({ label, checked, onChange }: { label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-center gap-2.5 min-h-11 font-semibold text-[15px] cursor-pointer">
      <input type="checkbox" className="w-5 h-5 accent-(--color-brand)" checked={checked} onChange={(e) => onChange(e.target.checked)} />{label}
    </label>
  );
}

export function Msg({ error, ok }: { error?: string; ok?: string }) {
  if (error) return <p role="alert" className="m-0 text-red-800 font-semibold">{error}</p>;
  if (ok) return <p role="status" className="m-0 text-green-800 font-semibold">{ok}</p>;
  return null;
}

/** লোড করে; 401 এলে লগইন পেজে পাঠায়। */
export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  const reload = useCallback(() => {
    api<T>(path).then((d) => { setData(d); setError(''); }).catch((e) => {
      if (e instanceof ApiError && e.status === 401) navigate('/admin/login');
      else setError(errorText(e));
    });
  }, [path, navigate]);
  useEffect(reload, [reload]);
  return { data, error, reload };
}

// ---------- লগইন ও সেটআপ ----------

function AuthBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-ground">
      <div className={`${card} w-full max-w-md flex flex-col gap-4 p-7`}>
        <div className="flex items-center gap-2.5 font-display font-bold text-xl"><img src="/logo.png" alt="" className="w-9 h-9" />Productly অ্যাডমিন</div>
        <h1 className="font-display font-bold text-2xl m-0">{title}</h1>
        {children}
      </div>
    </main>
  );
}

/** পাসওয়ার্ডের ঘর, পাশে দেখা/লুকানোর বোতাম। */
function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'className'>) {
  const [shown, setShown] = useState(false);
  const label = shown ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন';
  return (
    <span className="relative block">
      <input {...props} type={shown ? 'text' : 'password'} className={`${inputCls} pr-12`} />
      <button type="button" onClick={() => setShown((v) => !v)} aria-label={label} title={label} aria-pressed={shown}
        className="absolute right-0 top-0 h-11 w-11 flex items-center justify-center rounded-lg text-muted hover:text-ink cursor-pointer bg-transparent border-0">
        {shown ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
      </button>
    </span>
  );
}

function Login() {
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true); setError('');
    try { await api('/api/admin/login', { email: f.get('email'), password: f.get('password') }); navigate('/admin'); }
    catch (err) { setError(errorText(err)); setBusy(false); }
  }
  return (
    <AuthBox title="লগইন">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="ইমেইল"><input name="email" type="email" required autoComplete="username" className={inputCls} /></Field>
        <Field label="পাসওয়ার্ড"><PasswordInput name="password" required autoComplete="current-password" /></Field>
        <Msg error={error} />
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'ঢুকছে…' : 'লগইন'}</button>
      </form>
    </AuthBox>
  );
}

function Setup() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (f.get('password') !== f.get('again')) { setError('দুই ঘরের পাসওয়ার্ড মিলছে না।'); return; }
    setBusy(true); setError('');
    try { await api('/api/admin/setup', { token: params.get('token'), password: f.get('password') }); navigate('/admin'); }
    catch (err) { setError(errorText(err)); setBusy(false); }
  }
  return (
    <AuthBox title="পাসওয়ার্ড ঠিক করুন">
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label="নতুন পাসওয়ার্ড" hint="কমপক্ষে ১০ অক্ষর। অন্য কোথাও ব্যবহার করা পাসওয়ার্ড দেবেন না।">
          <PasswordInput name="password" required minLength={10} autoComplete="new-password" /></Field>
        <Field label="আবার লিখুন"><PasswordInput name="again" required minLength={10} autoComplete="new-password" /></Field>
        <Msg error={error} />
        <button type="submit" disabled={busy} className={btnPrimary}>{busy ? 'সেভ হচ্ছে…' : 'পাসওয়ার্ড সেভ করুন'}</button>
      </form>
    </AuthBox>
  );
}

// ---------- ড্যাশবোর্ড ----------

interface Dash { stats: Record<string, number>; low_stock: { name: string; label: string; free: number }[] }

function Dashboard() {
  const { data, error } = useLoad<Dash>('/api/admin/dashboard');
  if (error) return <Msg error={error} />;
  if (!data) return <p className="text-muted">লোড হচ্ছে…</p>;
  const s = data.stats;
  const tiles: [string, string, string?][] = [
    ['আজকের বিক্রি', taka(s.revenue_today), `${s.paid_today.toLocaleString('bn-BD')}টি অর্ডার`],
    ['মোট বিক্রি', taka(s.revenue), `${s.paid_orders.toLocaleString('bn-BD')}টি পরিশোধিত অর্ডার`],
    ['ডেলিভারি বাকি', s.to_deliver.toLocaleString('bn-BD'), 'টাকা এসেছে, পাঠানো হয়নি'],
    ['পেমেন্ট যাচাই চলছে', s.pending.toLocaleString('bn-BD')],
    ['চালু প্রোডাক্ট', s.active_products.toLocaleString('bn-BD')],
  ];
  return (
    <div className="flex flex-col gap-5">
      <h1 className="font-display font-bold text-3xl m-0">ড্যাশবোর্ড</h1>
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {tiles.map(([label, value, sub]) => (
          <div key={label} className={card}>
            <div className="text-sm text-muted">{label}</div>
            <div className="font-display font-bold text-2xl mt-1">{value}</div>
            {sub && <div className="text-sm text-muted mt-0.5">{sub}</div>}
          </div>
        ))}
      </div>
      {s.to_deliver > 0 && <Link to="/admin/orders?status=to_deliver" className="text-brand font-semibold">ডেলিভারি বাকি থাকা অর্ডারগুলো দেখুন →</Link>}
      {data.low_stock.length > 0 && (
        <div className={card}>
          <h2 className="font-display font-semibold text-xl m-0 mb-2">স্টক কমে এসেছে</h2>
          <ul className="m-0 pl-5 leading-relaxed">{data.low_stock.map((l) => <li key={l.name + l.label}>{l.name} ({l.label}): {l.free.toLocaleString('bn-BD')}টি কী বাকি</li>)}</ul>
        </div>
      )}
    </div>
  );
}

// ---------- কাঠামো ----------

const NAV: [string, string][] = [
  ['/admin', 'ড্যাশবোর্ড'], ['/admin/orders', 'অর্ডার'], ['/admin/products', 'প্রোডাক্ট'], ['/admin/categories', 'ক্যাটাগরি'],
  ['/admin/coupons', 'কুপন'], ['/admin/settings', 'সেটিংস'], ['/admin/pages', 'নীতি ও FAQ'], ['/admin/users', 'অ্যাডমিন ও স্টাফ'], ['/admin/audit', 'অ্যাক্টিভিটি লগ'],
];

function Shell() {
  const navigate = useNavigate();
  const { data } = useLoad<{ admin: { email: string } }>('/api/admin/me');
  async function logout() { await api('/api/admin/logout', {}).catch(() => {}); navigate('/admin/login'); }
  if (!data) return <main className="p-10 text-center text-muted">লোড হচ্ছে…</main>;
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-ground">
      <aside className="md:w-56 flex-none bg-white border-b md:border-b-0 md:border-r border-line p-3 flex md:flex-col gap-1 overflow-x-auto">
        <Link to="/admin" className="hidden md:flex items-center gap-2 font-display font-bold text-lg px-2 py-2 mb-2"><img src="/logo.png" alt="" className="w-8 h-8" />Productly</Link>
        {NAV.map(([to, label]) => (
          <NavLink key={to} to={to} end={to === '/admin'}
            className={({ isActive }) => `flex-none min-h-11 px-3 flex items-center rounded-lg font-semibold text-[15px] ${isActive ? 'bg-brand-soft text-brand-ink' : 'hover:bg-stone-100'}`}>{label}</NavLink>
        ))}
        <div className="md:mt-auto flex md:flex-col gap-1 md:pt-3 md:border-t border-line">
          <a href="/" className="flex-none min-h-11 px-3 flex items-center rounded-lg text-[15px] hover:bg-stone-100">সাইট দেখুন</a>
          <button type="button" onClick={logout} className="flex-none min-h-11 px-3 text-left rounded-lg text-[15px] hover:bg-stone-100 cursor-pointer bg-transparent border-0">লগআউট</button>
          <span className="hidden md:block px-3 py-1 text-xs text-muted break-all">{data.admin.email}</span>
        </div>
      </aside>
      <main className="flex-1 min-w-0 p-4 md:p-7">
        <div className="max-w-5xl">
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:id" element={<OrderDetail />} />
            <Route path="products" element={<Products />} />
            <Route path="products/:id" element={<ProductEditor />} />
            <Route path="categories" element={<Categories />} />
            <Route path="settings" element={<Settings />} />
            <Route path="pages" element={<Pages />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="users" element={<Users />} />
            <Route path="audit" element={<Audit />} />
          </Routes>
        </div>
      </main>
    </div>
  );
}

export default function Admin() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route path="setup" element={<Setup />} />
      <Route path="*" element={<Shell />} />
    </Routes>
  );
}
