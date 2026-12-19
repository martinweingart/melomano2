import type { SearchResults, Section } from "../../api-types.js";
import type { Db } from "../../db/connection.js";
import { albumInSections, artistInSections, createLibraryQueries } from "../library/queries.js";
import { createPlaylistRepository } from "../playlists/repository.js";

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

// Ids of the best matches by bm25 rank (lower is better), then alphabetically. Every
// category matches only on its own name: albums_fts and tracks_fts also index the artist
// (and album), but the {title} column filter leaves them out, so searching an album's name
// does not return all of its tracks. `sections` leaves out artists, albums and tracks that
// are not in them; genres are filtered afterwards and playlists never are.
const searches = (sections?: readonly Section[]) => ({
  artists: `
    SELECT a.id FROM artists_fts f JOIN artists a ON a.id = f.rowid
    WHERE artists_fts MATCH @match ${sections ? `AND ${artistInSections(sections)}` : ""}
    ORDER BY bm25(artists_fts), a.sort_key, a.id LIMIT @limit`,
  albums: `
    SELECT al.id FROM albums_fts f JOIN albums al ON al.id = f.rowid
    WHERE albums_fts MATCH '{title} : (' || @match || ')'
      ${sections ? `AND ${albumInSections(sections)}` : ""}
    ORDER BY bm25(albums_fts), al.sort_key, al.id
    LIMIT @limit`,
  tracks: `
    SELECT t.id FROM tracks_fts f JOIN tracks t ON t.id = f.rowid
    JOIN albums al ON al.id = t.album_id
    WHERE tracks_fts MATCH '{title} : (' || @match || ')'
      ${sections ? `AND ${albumInSections(sections)}` : ""}
    ORDER BY bm25(tracks_fts), t.sort_key, t.id
    LIMIT @limit`,
  genres: `
    SELECT g.id FROM genres_fts f JOIN genres g ON g.id = f.rowid
    WHERE genres_fts MATCH @match ORDER BY bm25(genres_fts), g.name_key, g.id LIMIT @limit`,
  playlists: `
    SELECT p.id FROM playlists_fts f JOIN playlists p ON p.id = f.rowid
    WHERE playlists_fts MATCH @match ORDER BY bm25(playlists_fts), p.name COLLATE NOCASE, p.id LIMIT @limit`,
});

export function createSearchQueries(db: Db) {
  const library = createLibraryQueries(db);
  const playlists = createPlaylistRepository(db);

  /** Searches every category, returning at most `limit` results for each. */
  function search(input: string, limit: number, sections?: readonly Section[]): SearchResults {
    const match = toMatchQuery(input);
    if (match === undefined) {
      return { artists: [], albums: [], tracks: [], genres: [], playlists: [] };
    }
    const sql = searches(sections);
    const ids = (type: keyof SearchResults, max = limit) =>
      db.prepare(sql[type]).pluck().all({ match, limit: max }) as number[];
    const genres = new Map(library.listGenres({ sections }).map((genre) => [genre.id, genre]));
    return {
      artists: library.artistsByIds(ids("artists")),
      albums: library.albumsByIds(ids("albums")),
      tracks: library.tracksByIds(ids("tracks")),
      genres: ids("genres", -1)
        .flatMap((id) => genres.get(id) ?? [])
        .slice(0, limit),
      playlists: playlists.summariesByIds(ids("playlists")),
    };
  }

  return { search };
}
