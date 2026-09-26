import type { Migration } from "../migrate.js";

export default {
  version: 1,
  name: "library",
  sql: `
    CREATE TABLE artists (
      id             INTEGER PRIMARY KEY,
      name           TEXT NOT NULL,
      name_key       TEXT NOT NULL,
      sort_name      TEXT,
      musicbrainz_id TEXT
    );
    -- Identity: MBID when present, otherwise the normalized name (decision 0002).
    CREATE UNIQUE INDEX artists_mbid ON artists (musicbrainz_id) WHERE musicbrainz_id IS NOT NULL;
    CREATE UNIQUE INDEX artists_name_key_no_mbid ON artists (name_key) WHERE musicbrainz_id IS NULL;
    CREATE INDEX artists_name_key ON artists (name_key);

    CREATE TABLE albums (
      id             INTEGER PRIMARY KEY,
      title          TEXT NOT NULL,
      title_key      TEXT NOT NULL,
      artist_id      INTEGER NOT NULL REFERENCES artists (id),
      musicbrainz_id TEXT
    );
    CREATE UNIQUE INDEX albums_mbid ON albums (musicbrainz_id) WHERE musicbrainz_id IS NOT NULL;
    CREATE UNIQUE INDEX albums_title_key_no_mbid ON albums (artist_id, title_key) WHERE musicbrainz_id IS NULL;
    CREATE INDEX albums_artist_title_key ON albums (artist_id, title_key);

    CREATE TABLE tracks (
      id             INTEGER PRIMARY KEY,
      path           TEXT NOT NULL UNIQUE,
      file_size      INTEGER NOT NULL,
      file_mtime_ms  INTEGER NOT NULL,
      title          TEXT NOT NULL,
      artist_id      INTEGER NOT NULL REFERENCES artists (id),
      album_id       INTEGER NOT NULL REFERENCES albums (id),
      track_number   INTEGER,
      disc_number    INTEGER,
      year           INTEGER,
      duration_ms    INTEGER,
      codec          TEXT,
      container      TEXT,
      bitrate        INTEGER,
      sample_rate    INTEGER,
      musicbrainz_id TEXT,
      last_seen_scan INTEGER NOT NULL,
      created_at     INTEGER NOT NULL,
      updated_at     INTEGER NOT NULL
    );
    CREATE INDEX tracks_artist ON tracks (artist_id);
    CREATE INDEX tracks_album ON tracks (album_id);
    CREATE INDEX tracks_last_seen_scan ON tracks (last_seen_scan);

    CREATE TABLE genres (
      id       INTEGER PRIMARY KEY,
      name     TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE
    );

    CREATE TABLE track_genres (
      track_id INTEGER NOT NULL REFERENCES tracks (id) ON DELETE CASCADE,
      genre_id INTEGER NOT NULL REFERENCES genres (id) ON DELETE CASCADE,
      PRIMARY KEY (track_id, genre_id)
    );
    CREATE INDEX track_genres_genre ON track_genres (genre_id);

    CREATE TABLE scans (
      id          INTEGER PRIMARY KEY,
      started_at  INTEGER NOT NULL,
      finished_at INTEGER,
      status      TEXT NOT NULL CHECK (status IN ('running', 'completed', 'failed')),
      stats       TEXT
    );
  `,
} satisfies Migration;
