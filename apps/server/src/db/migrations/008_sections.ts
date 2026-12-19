import type { Migration } from "../migrate.js";

// The part of the library an album is in, given by the folder its files are in (decision
// 0012). It is part of the album's identity: a copy on trial of an album that is already in
// the catalog is another album, so deleting it never touches the one in the catalog.
// Existing albums start as 'main'; the next scan moves the ones in other folders.
export default {
  version: 8,
  name: "sections",
  sql: `
    ALTER TABLE albums ADD COLUMN section TEXT NOT NULL DEFAULT 'main'
      CHECK (section IN ('main', 'classical', 'trial'));
    DROP INDEX albums_mbid;
    DROP INDEX albums_title_key_no_mbid;
    CREATE UNIQUE INDEX albums_mbid ON albums (musicbrainz_id, section)
      WHERE musicbrainz_id IS NOT NULL;
    CREATE UNIQUE INDEX albums_title_key_no_mbid ON albums (artist_id, title_key, section)
      WHERE musicbrainz_id IS NULL;
    CREATE INDEX albums_section ON albums (section, sort_key);
  `,
} satisfies Migration;
