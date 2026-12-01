// Cloudflare-এর প্রিভিউ build-এ (main ছাড়া অন্য ব্রাঞ্চ) প্রিভিউ ডাটাবেসে migration চালায়।
// লোকালে বা main-এর build-এ কিছুই করে না: আসল ডাটাবেসের migration চলে `npm run deploy`-এ।
import { execSync } from 'node:child_process';

const branch = process.env.WORKERS_CI_BRANCH;
if (!branch || branch === 'main') {
  console.log('preview-migrate: skipped (not a preview build)');
} else {
  console.log(`preview-migrate: applying migrations to productly-preview for branch ${branch}`);
  execSync('npx wrangler d1 migrations apply productly-preview --remote --env previewdb', { stdio: 'inherit' });
}
