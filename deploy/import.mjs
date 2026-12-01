// D1-এর SQL export থেকে VPS-এর ডাটাবেস বানায়: node import.mjs <dump.sql> <db.sqlite>
// আগে থেকে ডাটাবেস থাকলে কিছুই করে না, যাতে চালু দোকানের ডাটা মুছে না যায়।
import { existsSync, renameSync, rmSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';

const [dump, target] = process.argv.slice(2);
if (!dump || !target) throw new Error('usage: node import.mjs <dump.sql> <db.sqlite>');
if (existsSync(target)) {
  console.log('database already exists, import skipped:', target);
  process.exit(0);
}
const tmp = `${target}.importing`;
rmSync(tmp, { force: true });
const db = new DatabaseSync(tmp, { enableForeignKeyConstraints: false });
db.exec('begin');
db.exec(readFileSync(dump, 'utf8'));
db.exec('commit');
const broken = db.prepare('pragma foreign_key_check').all();
if (broken.length) throw new Error(`foreign key check failed: ${broken.length} rows`);
for (const t of ['products', 'product_plans', 'orders', 'admin_users', 'settings', 'pages']) {
  console.log(t, db.prepare(`select count(*) as n from ${t}`).get().n);
}
db.close();
renameSync(tmp, target);
