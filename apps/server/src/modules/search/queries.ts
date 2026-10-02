import type { Db } from "../../db/connection.js";
import {
  type AlbumSummary,
  type ArtistSummary,
  createLibraryQueries,
  type GenreSummary,
  type TrackSummary,
} from "../library/queries.js";

export interface SearchResults {
  artists: ArtistSummary[];
  albums: AlbumSummary[];
  tracks: TrackSummary[];
  genres: GenreSummary[];
}

/**
 * Turns user input into an FTS5 query where every word is a prefix and all must match:
 * `pink flo` → `"pink"* "flo"*`. Words are split the way the unicode61 tokenizer splits
 * them, so FTS5 syntax (quotes, AND, NEAR, column filters) in the input is never interpreted.
 * Returns undefined if the input has no words.
 */
export function toMatchQuery(input: string): string | undefined {
  const words = input.normalize("NFC").match(/[\p{L}\p{N}\p{M}]+/gu);
  return words ? words.map((word) => `"${word}"*`).join(" ") : undefined;
}

// Ids of the best matches: bm25 rank (column weights favor the entity's own name), then
// alphabetical order. bm25 is lower for better matches.
const SEARCHES = {
  artists: `
    SELECT a.id FROM artists_fts f JOIN artists a ON a.id = f.rowid
    WHERE artists_fts MATCH @match ORDER BY bm25(artists_fts), a.sort_key, a.id LIMIT @limit`,
  albums: `
    SELECT al.id FROM albums_fts f JOIN albums al ON al.id = f.rowid
    WHERE albums_fts MATCH @match ORDER BY bm25(albums_fts, 10, 4), al.sort_key, al.id
    LIMIT @limit`,
  tracks: `
    SELECT t.id FROM tracks_fts f JOIN tracks t ON t.id = f.rowid
    WHERE tracks_fts MATCH @match ORDER BY bm25(tracks_fts, 10, 4, 2), t.sort_key, t.id
    LIMIT @limit`,
  genres: `
    SELECT g.id FROM genres_fts f JOIN genres g ON g.id = f.rowid
    WHERE genres_fts MATCH @match ORDER BY bm25(genres_fts), g.name_key, g.id LIMIT @limit`,
};

export function createSearchQueries(db: Db) {
  const library = createLibraryQueries(db);
  const stmt = Object.fromEntries(
    Object.entries(SEARCHES).map(([type, sql]) => [type, db.prepare(sql).pluck()]),
  ) as Record<keyof SearchResults, ReturnType<Db["prepare"]>>;

  /** Searches every category, returning at most `limit` results for each. */
  function search(input: string, limit: number): SearchResults {
    const match = toMatchQuery(input);
    if (match === undefined) return { artists: [], albums: [], tracks: [], genres: [] };
    const ids = (type: keyof SearchResults) => stmt[type].all({ match, limit }) as number[];
    return {
      artists: library.artistsByIds(ids("artists")),
      albums: library.albumsByIds(ids("albums")),
      tracks: library.tracksByIds(ids("tracks")),
      genres: library.genresByIds(ids("genres")),
    };
  }

  return { search };
}
