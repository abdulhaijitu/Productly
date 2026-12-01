export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();

// বিভ্রান্তিকর অক্ষর (0/O, 1/I) বাদ
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function orderNo(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  let s = '';
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `PRD-${s}`;
}

export function normalizeEmail(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const e = v.trim().toLowerCase();
  return e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) ? e : null;
}

// বাংলাদেশি মোবাইল: 01XXXXXXXXX, +8801XXXXXXXXX বা 8801XXXXXXXXX → 8801XXXXXXXXX
export function normalizeWhatsapp(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  let d = v.replace(/[^\d]/g, '');
  if (d.startsWith('880')) d = d.slice(2);
  return /^01[3-9]\d{8}$/.test(d) ? `88${d}` : null;
}

/**
 * সহজ rate limit: এক IP থেকে নির্দিষ্ট সময়ে নির্দিষ্ট সংখ্যার বেশি অনুরোধ হলে false।
 * গণনা D1-এ এক ধাপের upsert-এ হয়, তাই একসাথে আসা অনুরোধেও ঠিক থাকে।
 */
export async function allow(db: D1Database, req: Request, action: string, max: number, windowSec: number): Promise<boolean> {
  const ip = req.headers.get('CF-Connecting-IP') ?? 'local';
  const nowSec = Math.floor(Date.now() / 1000);
  const cut = nowSec - windowSec;
  const row = await db.prepare(
    `insert into rate_limits (key, count, window_start) values (?1, 1, ?2)
     on conflict(key) do update set
       count = case when window_start < ?3 then 1 else count + 1 end,
       window_start = case when window_start < ?3 then ?2 else window_start end
     returning count`,
  ).bind(`${action}:${ip}`, nowSec, cut).first<{ count: number }>();
  return !row || row.count <= max;
}
