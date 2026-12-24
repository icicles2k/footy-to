import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { env } from '../env.js';

class CooldownStore {
  private readonly db: Database.Database;
  private readonly select: Database.Statement<[string, string]>;
  private readonly consumeStatement: Database.Statement<[string, string, number, number]>;
  private readonly purge: Database.Statement<[number]>;

  public constructor(path: string) {
    const file = resolve(path);

    mkdirSync(dirname(file), { recursive: true });

    this.db = new Database(file);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('synchronous = NORMAL');
    this.db.pragma('busy_timeout = 5000');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS cooldowns (
        command    TEXT    NOT NULL,
        user_id    TEXT    NOT NULL,
        expires_at INTEGER NOT NULL,
        PRIMARY KEY (command, user_id)
      ) WITHOUT ROWID;
    `);

    this.select = this.db.prepare('SELECT expires_at FROM cooldowns WHERE command = ? AND user_id = ?');
    this.consumeStatement = this.db.prepare(
      `INSERT INTO cooldowns (command, user_id, expires_at) VALUES (?, ?, ?)
       ON CONFLICT (command, user_id) DO UPDATE SET expires_at = excluded.expires_at
       WHERE cooldowns.expires_at <= ?
       RETURNING expires_at`
    );
    this.purge = this.db.prepare('DELETE FROM cooldowns WHERE expires_at <= ?');
  }

  public consume(command: string, userId: string, seconds: number): number {
    const now = Date.now();
    const consumed = this.consumeStatement.get(command, userId, now + seconds * 1000, now);

    if (consumed) return 0;

    const row = this.select.get(command, userId) as { expires_at: number } | undefined;

    return Math.max(0, (row?.expires_at ?? now) - now);
  }

  public purgeExpired(): number {
    return this.purge.run(Date.now()).changes;
  }

  public close(): void {
    this.db.close();
  }
}

export const cooldowns = new CooldownStore(env.sqliteUrl);