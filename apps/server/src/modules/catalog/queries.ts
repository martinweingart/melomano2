import type { Catalog, CatalogAlbum, CatalogPlaylist, CatalogTrack, Ref } from "../../api-types.js";
import type { Config } from "../../config.js";
import type { Db } from "../../db/connection.js";
import { ALBUM_LIST_SQL, createLibraryQueries, TRACK_LIST_ORDER } from "../library/queries.js";
import { createPlaylistRepository } from "../playlists/repository.js";

type TrackRow = Omit<CatalogTrack, "genreIds">;

/** The whole library in one object, for clients that keep a copy (decision 0013). */
export function createCatalogQueries(db: Db, config: Config) {
  const sections = [...new Set(config.musicRoots.map((root) => root.section))];
  const library = createLibraryQueries(db);
  const playlists = createPlaylistRepository(db);

  const stmt = {
    libraryId: db.prepare<[], string>("SELECT value FROM meta WHERE key = 'library_id'").pluck(),
    artists: db.prepare<[], Ref>("SELECT id, name FROM artists ORDER BY sort_key, id"),
    albums: db.prepare<[], CatalogAlbum>(ALBUM_LIST_SQL),
    tracks: db.prepare<[], TrackRow>(
      `SELECT t.id, t.title, t.artist_id AS artistId, t.album_id AS albumId,
         t.disc_number AS discNumber, t.track_number AS trackNumber, t.year,
         t.duration_ms AS durationMs, t.cover_hash AS coverId, t.created_at AS addedAt
       FROM tracks t JOIN artists ar ON ar.id = t.artist_id JOIN albums al ON al.id = t.album_id
       ORDER BY ${TRACK_LIST_ORDER}`,
    ),
    trackGenres: db.prepare<[], { trackId: number; genreId: number }>(
      "SELECT track_id AS trackId, genre_id AS genreId FROM track_genres ORDER BY genre_id",
    ),
    playlistItems: db.prepare<[], { playlistId: number; id: number; trackId: number }>(
      `SELECT playlist_id AS playlistId, id, track_id AS trackId FROM playlist_tracks
       ORDER BY playlist_id, position, id`,
    ),
  };

  // In a transaction, so a scan from the CLI does not change it halfway.
  return db.transaction((): Catalog => {
    const genreIds = new Map<number, number[]>();
    for (const { trackId, genreId } of stmt.trackGenres.all()) {
      const ids = genreIds.get(trackId);
      if (ids) ids.push(genreId);
      else genreIds.set(trackId, [genreId]);
    }
    const items = new Map<number, CatalogPlaylist["items"]>();
    for (const { playlistId, id, trackId } of stmt.playlistItems.all()) {
      const list = items.get(playlistId);
      if (list) list.push({ id, trackId });
      else items.set(playlistId, [{ id, trackId }]);
    }
    return {
      libraryId: stmt.libraryId.get() as string,
      sections,
      artists: stmt.artists.all(),
      albums: stmt.albums.all(),
      tracks: stmt.tracks
        .all()
        .map((track) => ({ ...track, genreIds: genreIds.get(track.id) ?? [] })),
      genres: library.listGenres().map(({ id, name }) => ({ id, name })),
      playlists: playlists.list().map(({ id, name, description }) => ({
        id,
        name,
        description,
        items: items.get(id) ?? [],
      })),
    };
  });
}
