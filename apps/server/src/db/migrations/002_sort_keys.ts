import { sortKey } from "../../modules/library/normalize.js";
import type { Migration } from "../migrate.js";

export default {
  version: 2,
  name: "sort_keys",
  sql: `
    ALTER TABLE artists ADD COLUMN sort_key TEXT NOT NULL DEFAULT '';
    ALTER TABLE albums ADD COLUMN sort_key TEXT NOT NULL DEFAULT '';
    ALTER TABLE tracks ADD COLUMN sort_key TEXT NOT NULL DEFAULT '';
    CREATE INDEX artists_sort_key ON artists (sort_key);
    CREATE INDEX albums_sort_key ON albums (sort_key);
    CREATE INDEX tracks_sort_key ON tracks (sort_key);
  `,
  up(db) {
    // Backfill rows scanned before this migration; the scanner fills new ones.
    for (const [table, source] of [
      ["artists", "coalesce(sort_name, name)"],
      ["albums", "title"],
      ["tracks", "title"],
    ] as const) {
      const rows = db
        .prepare<[], { id: number; value: string }>(`SELECT id, ${source} AS value FROM ${table}`)
        .all();
      const update = db.prepare(`UPDATE ${table} SET sort_key = ? WHERE id = ?`);
      for (const { id, value } of rows) update.run(sortKey(value), id);
    }
  },
} satisfies Migration;
