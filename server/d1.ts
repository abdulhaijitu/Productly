// D1-এর যেটুকু API এই অ্যাপ ব্যবহার করে, Node-এর built-in SQLite দিয়ে তা-ই।
import { DatabaseSync, type SQLInputValue } from 'node:sqlite';

const toSql = (v: unknown): SQLInputValue =>
  v === undefined || v === null ? null : typeof v === 'boolean' ? Number(v) : v instanceof ArrayBuffer ? new Uint8Array(v) : (v as SQLInputValue);

class Statement {
  constructor(private db: DatabaseSync, private sql: string, private args: unknown[] = []) {}

  bind(...args: unknown[]) {
    return new Statement(this.db, this.sql, args);
  }

  // ?1, ?2 ধরনের নম্বর দেওয়া প্যারামিটারকে সাধারণ ? বানানো হয়
  private compile() {
    const params: unknown[] = [];
    const numbered = /\?(\d+)/.test(this.sql);
    const sql = numbered ? this.sql.replace(/\?(\d+)/g, (_, n) => (params.push(this.args[Number(n) - 1]), '?')) : this.sql;
    return { stmt: this.db.prepare(sql), params: (numbered ? params : this.args).map(toSql) };
  }

  allSync() {
    const { stmt, params } = this.compile();
    return stmt.all(...params).map((r) => ({ ...r }));
  }

  runSync() {
    const { stmt, params } = this.compile();
    const r = stmt.run(...params);
    return { success: true, results: [], meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }

  async first(column?: string) {
    const row = this.allSync()[0] as Record<string, unknown> | undefined;
    if (!row) return null;
    return column ? row[column] : row;
  }

  async all() {
    return { success: true, results: this.allSync(), meta: {} };
  }

  async run() {
    return this.runSync();
  }
}

export function openD1(path: string) {
  const db = new DatabaseSync(path);
  db.exec('pragma journal_mode = wal; pragma busy_timeout = 5000; pragma foreign_keys = on;');
  return {
    raw: db,
    prepare: (sql: string) => new Statement(db, sql),
    // D1-এর batch এক transaction; এখানে পুরোটা synchronous, তাই মাঝখানে অন্য অনুরোধ ঢোকে না
    async batch(statements: Statement[]) {
      db.exec('begin immediate');
      try {
        const out = statements.map((s) => s.runSync());
        db.exec('commit');
        return out;
      } catch (e) {
        db.exec('rollback');
        throw e;
      }
    },
  };
}
