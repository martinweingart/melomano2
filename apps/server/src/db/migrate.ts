import type { Db } from "./connection.js";

export interface Migration {
  version: number;
  name: string;
  sql: string;
  /** Optional data step run after `sql`, inside the same transaction. */
  up?: (db: Db) => void;
}

/**
 * Applies pending migrations in order. The current schema version is stored in
 * SQLite's `PRAGMA user_version`. Each migration runs in its own transaction.
 * Returns the number of migrations applied.
 */
export function migrate(db: Db, migrations: readonly Migration[]): number {
  migrations.forEach((m, i) => {
    if (m.version !== i + 1) {
      throw new Error(`Migration "${m.name}" has version ${m.version}, expected ${i + 1}`);
    }
  });

  const current = db.pragma("user_version", { simple: true }) as number;
  if (current > migrations.length) {
    throw new Error(
      `Database schema version ${current} is newer than this server supports (${migrations.length})`,
    );
  }

  const pending = migrations.slice(current);
  for (const m of pending) {
    db.transaction(() => {
      db.exec(m.sql);
      m.up?.(db);
      db.pragma(`user_version = ${m.version}`);
    })();
  }
  return pending.length;
}
