import type { Migration } from "../migrate.js";

// Full-text indexes for /api/search (decision 0005). They are contentless (they only map
// words to ids) and kept in sync by triggers, so the scanner does not need to know about them.
// Albums are also indexed by artist, and tracks by artist and album, so "floyd money" works.
const TRACK_ROW = `
  SELECT t.id, t.title, ar.name, al.title FROM tracks t
  JOIN artists ar ON ar.id = t.artist_id JOIN albums al ON al.id = t.album_id`;

const ALBUM_ROW = `
  SELECT al.id, al.title, ar.name FROM albums al JOIN artists ar ON ar.id = al.artist_id`;

const OPTIONS = `content = '', contentless_delete = 1,
  tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'`;

export default {
  version: 3,
  name: "search",
  sql: `
    CREATE VIRTUAL TABLE artists_fts USING fts5 (name, ${OPTIONS});
    CREATE VIRTUAL TABLE albums_fts USING fts5 (title, artist, ${OPTIONS});
    CREATE VIRTUAL TABLE tracks_fts USING fts5 (title, artist, album, ${OPTIONS});
    CREATE VIRTUAL TABLE genres_fts USING fts5 (name, ${OPTIONS});

    INSERT INTO artists_fts (rowid, name) SELECT id, name FROM artists;
    INSERT INTO albums_fts (rowid, title, artist) ${ALBUM_ROW};
    INSERT INTO tracks_fts (rowid, title, artist, album) ${TRACK_ROW};
    INSERT INTO genres_fts (rowid, name) SELECT id, name FROM genres;

    CREATE TRIGGER artists_fts_insert AFTER INSERT ON artists BEGIN
      INSERT INTO artists_fts (rowid, name) VALUES (new.id, new.name);
    END;
    CREATE TRIGGER artists_fts_delete AFTER DELETE ON artists BEGIN
      DELETE FROM artists_fts WHERE rowid = old.id;
    END;
    -- The scanner never renames an artist or album, but a rename must not leave stale words.
    CREATE TRIGGER artists_fts_update AFTER UPDATE OF name ON artists
    WHEN old.name IS NOT new.name BEGIN
      DELETE FROM artists_fts WHERE rowid = old.id;
      INSERT INTO artists_fts (rowid, name) VALUES (new.id, new.name);
      DELETE FROM albums_fts WHERE rowid IN (SELECT id FROM albums WHERE artist_id = new.id);
      INSERT INTO albums_fts (rowid, title, artist) ${ALBUM_ROW} WHERE al.artist_id = new.id;
      DELETE FROM tracks_fts WHERE rowid IN (SELECT id FROM tracks WHERE artist_id = new.id);
      INSERT INTO tracks_fts (rowid, title, artist, album) ${TRACK_ROW} WHERE t.artist_id = new.id;
    END;

    CREATE TRIGGER albums_fts_insert AFTER INSERT ON albums BEGIN
      INSERT INTO albums_fts (rowid, title, artist) ${ALBUM_ROW} WHERE al.id = new.id;
    END;
    CREATE TRIGGER albums_fts_delete AFTER DELETE ON albums BEGIN
      DELETE FROM albums_fts WHERE rowid = old.id;
    END;
    CREATE TRIGGER albums_fts_update AFTER UPDATE OF title, artist_id ON albums
    WHEN old.title IS NOT new.title OR old.artist_id IS NOT new.artist_id BEGIN
      DELETE FROM albums_fts WHERE rowid = old.id;
      INSERT INTO albums_fts (rowid, title, artist) ${ALBUM_ROW} WHERE al.id = new.id;
      DELETE FROM tracks_fts WHERE rowid IN (SELECT id FROM tracks WHERE album_id = new.id);
      INSERT INTO tracks_fts (rowid, title, artist, album) ${TRACK_ROW} WHERE t.album_id = new.id;
    END;

    CREATE TRIGGER tracks_fts_insert AFTER INSERT ON tracks BEGIN
      INSERT INTO tracks_fts (rowid, title, artist, album) ${TRACK_ROW} WHERE t.id = new.id;
    END;
    CREATE TRIGGER tracks_fts_delete AFTER DELETE ON tracks BEGIN
      DELETE FROM tracks_fts WHERE rowid = old.id;
    END;
    -- The scanner rewrites every column of a modified file; reindex only if the words changed.
    CREATE TRIGGER tracks_fts_update AFTER UPDATE OF title, artist_id, album_id ON tracks
    WHEN old.title IS NOT new.title OR old.artist_id IS NOT new.artist_id
      OR old.album_id IS NOT new.album_id BEGIN
      DELETE FROM tracks_fts WHERE rowid = old.id;
      INSERT INTO tracks_fts (rowid, title, artist, album) ${TRACK_ROW} WHERE t.id = new.id;
    END;

    CREATE TRIGGER genres_fts_insert AFTER INSERT ON genres BEGIN
      INSERT INTO genres_fts (rowid, name) VALUES (new.id, new.name);
    END;
    CREATE TRIGGER genres_fts_delete AFTER DELETE ON genres BEGIN
      DELETE FROM genres_fts WHERE rowid = old.id;
    END;
    CREATE TRIGGER genres_fts_update AFTER UPDATE OF name ON genres
    WHEN old.name IS NOT new.name BEGIN
      DELETE FROM genres_fts WHERE rowid = old.id;
      INSERT INTO genres_fts (rowid, name) VALUES (new.id, new.name);
    END;
  `,
} satisfies Migration;
