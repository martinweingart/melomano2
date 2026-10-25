import type { Migration } from "../migrate.js";

// A random id of this database, in /api/health. Library ids only mean something within one
// database, so Android uses it to tell whether its downloads belong to a server.
export default {
  version: 7,
  name: "library id",
  sql: `
    CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL) WITHOUT ROWID;
    INSERT INTO meta (key, value) VALUES ('library_id', lower(hex(randomblob(16))));
  `,
} satisfies Migration;
