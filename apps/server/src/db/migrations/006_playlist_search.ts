import type { Migration } from "../migrate.js";

// Playlists in /api/search: same kind of index as 003, kept in sync by triggers.
const OPTIONS = `content = '', contentless_delete = 1,
  tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'`;

export default {
  version: 6,
  name: "playlist search",
  sql: `
    CREATE VIRTUAL TABLE playlists_fts USING fts5 (name, ${OPTIONS});
    INSERT INTO playlists_fts (rowid, name) SELECT id, name FROM playlists;

    CREATE TRIGGER playlists_fts_insert AFTER INSERT ON playlists BEGIN
      INSERT INTO playlists_fts (rowid, name) VALUES (new.id, new.name);
    END;
    CREATE TRIGGER playlists_fts_delete AFTER DELETE ON playlists BEGIN
      DELETE FROM playlists_fts WHERE rowid = old.id;
    END;
    CREATE TRIGGER playlists_fts_update AFTER UPDATE OF name ON playlists
    WHEN old.name IS NOT new.name BEGIN
      DELETE FROM playlists_fts WHERE rowid = old.id;
      INSERT INTO playlists_fts (rowid, name) VALUES (new.id, new.name);
    END;
  `,
} satisfies Migration;
