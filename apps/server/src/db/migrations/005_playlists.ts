import type { Migration } from "../migrate.js";

export default {
  version: 5,
  name: "playlists",
  sql: `
    CREATE TABLE playlists (
      id          INTEGER PRIMARY KEY,
      name        TEXT NOT NULL,
      description TEXT,
      created_at  INTEGER NOT NULL,
      updated_at  INTEGER NOT NULL
    );

    -- Entries have their own id so the same track can appear more than once.
    -- position is 0..n-1 after every change made through the API (decision 0007).
    CREATE TABLE playlist_tracks (
      id          INTEGER PRIMARY KEY,
      playlist_id INTEGER NOT NULL REFERENCES playlists (id) ON DELETE CASCADE,
      track_id    INTEGER NOT NULL REFERENCES tracks (id) ON DELETE CASCADE,
      position    INTEGER NOT NULL,
      added_at    INTEGER NOT NULL
    );
    CREATE INDEX playlist_tracks_order ON playlist_tracks (playlist_id, position);
    CREATE INDEX playlist_tracks_track ON playlist_tracks (track_id);
  `,
} satisfies Migration;
