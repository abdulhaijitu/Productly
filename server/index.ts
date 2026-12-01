// VPS-এ অ্যাপ চালানোর প্রবেশপথ। worker/ ফোল্ডারের কোড অপরিবর্তিত; Cloudflare-এর
// D1, static assets আর cron-এর জায়গা এই ফাইল নেয়।
import { serve } from '@hono/node-server';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { BlockList, isIP } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import worker from '../worker/index';
import { openD1 } from './d1';

const ROOT = resolve(process.env.APP_ROOT ?? '.');
const DIST = join(ROOT, 'dist');
const DATA = resolve(process.env.DATA_DIR ?? join(ROOT, 'data'));
const BACKUPS = join(DATA, 'backups');
mkdirSync(BACKUPS, { recursive: true });

const db = openD1(join(DATA, 'productly.sqlite'));

// wrangler-এর মতোই d1_migrations টেবিলে হিসাব রাখে, তাই D1 থেকে আনা ডাটাতেও ঠিক চলে
function migrate() {
  db.raw.exec('create table if not exists d1_migrations (id integer primary key autoincrement, name text unique, applied_at timestamp default current_timestamp not null)');
  const done = new Set(db.raw.prepare('select name from d1_migrations').all().map((r) => r.name));
  const dir = join(ROOT, 'migrations');
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
    if (done.has(file)) continue;
    db.raw.exec('begin');
    try {
      db.raw.exec(readFileSync(join(dir, file), 'utf8'));
      db.raw.prepare('insert into d1_migrations (name) values (?)').run(file);
      db.raw.exec('commit');
    } catch (e) {
      db.raw.exec('rollback');
      throw e;
    }
    console.log('migration applied:', file);
  }
}

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

const isFile = (p: string) => existsSync(p) && statSync(p).isFile();

// Cloudflare-এর assets binding-এর বদলি: ফাইল থাকলে ফাইল, নাহলে SPA-র index.html
const assets = {
  async fetch(req: Request): Promise<Response> {
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method Not Allowed', { status: 405 });
    let path: string;
    try { path = decodeURIComponent(new URL(req.url).pathname); } catch { return new Response('Bad Request', { status: 400 }); }
    let file = resolve(DIST, `.${path}`);
    if (!file.startsWith(DIST + sep) || !isFile(file)) {
      if (path.startsWith('/assets/')) return new Response('Not Found', { status: 404 });
      file = join(DIST, 'index.html');
    }
    const headers = {
      'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
      'Cache-Control': path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
      'X-Content-Type-Options': 'nosniff',
    };
    return new Response(req.method === 'HEAD' ? null : new Uint8Array(await readFile(file)), { headers });
  },
};

const env = {
  DB: db,
  ASSETS: assets,
  BDPAY_API_KEY: process.env.BDPAY_API_KEY ?? '',
  BDPAY_BASE_URL: process.env.BDPAY_BASE_URL || 'https://payment.bdpayment.online',
  SITE_URL: process.env.SITE_URL ?? '',
  RESEND_API_KEY: process.env.RESEND_API_KEY ?? '',
  EMAIL_FROM: process.env.EMAIL_FROM ?? '',
  ENVIRONMENT: process.env.ENVIRONMENT ?? 'production',
} as any;

const ctx = {
  waitUntil: (p: Promise<unknown>) => void p.catch((e) => console.error(e)),
  passThroughOnException: () => {},
} as any;

// rate limit CF-Connecting-IP দেখে। অনুরোধ সত্যিই Cloudflare থেকে এলে তবেই হেডারটা বিশ্বাস করা হয়।
const cloudflare = new BlockList();
for (const cidr of [
  '173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18',
  '190.93.240.0/20', '188.114.96.0/20', '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13',
  '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22', '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32',
  '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32',
]) {
  const [net, bits] = cidr.split('/');
  cloudflare.addSubnet(net, Number(bits), net.includes(':') ? 'ipv6' : 'ipv4');
}

function withClientIp(req: Request, socketIp: string): Request {
  // nginx একই মেশিনে বসে X-Real-IP দেয়
  const local = socketIp === '127.0.0.1' || socketIp === '::1' || socketIp === '::ffff:127.0.0.1';
  const peer = (local && req.headers.get('X-Real-IP')) || socketIp;
  const family = isIP(peer);
  const viaCloudflare = family !== 0 && cloudflare.check(peer, family === 6 ? 'ipv6' : 'ipv4');
  const headers = new Headers(req.headers);
  if (!viaCloudflare || !headers.get('CF-Connecting-IP')) headers.set('CF-Connecting-IP', peer || 'local');
  return new Request(req, { headers, duplex: 'half' } as RequestInit);
}

// Cloudflare cron-এর বদলি
let running = false;
async function cron() {
  if (running) return;
  running = true;
  const pending: Promise<unknown>[] = [];
  try {
    await worker.scheduled({} as any, env, { ...ctx, waitUntil: (p: Promise<unknown>) => pending.push(p) });
    await Promise.all(pending);
  } catch (e) {
    console.error('cron', e);
  } finally {
    running = false;
  }
}

// D1 Time Travel-এর বদলে দিনে একটা ব্যাকআপ, ১৪ দিন রাখা হয়
function backup() {
  try {
    const file = join(BACKUPS, `productly-${new Date().toISOString().slice(0, 10)}.sqlite`);
    if (!existsSync(file)) db.raw.prepare('vacuum into ?').run(file);
    for (const old of readdirSync(BACKUPS).filter((f) => f.endsWith('.sqlite')).sort().slice(0, -14)) unlinkSync(join(BACKUPS, old));
  } catch (e) {
    console.error('backup', e);
  }
}

migrate();
backup();
setInterval(backup, 3_600_000);
setInterval(cron, 5 * 60_000);
void cron();

const port = Number(process.env.PORT) || 3020;
const hostname = process.env.HOST || '127.0.0.1';
serve({
  port,
  hostname,
  fetch: (req, node: any) => worker.fetch(withClientIp(req, node.incoming.socket.remoteAddress ?? ''), env, ctx),
}, () => console.log(`productly listening on ${hostname}:${port}`));
