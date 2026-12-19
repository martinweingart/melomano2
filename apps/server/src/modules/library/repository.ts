import type { Section } from "../../api-types.js";
import type { Db } from "../../db/connection.js";
import { normalizeKey, sortKey } from "./normalize.js";

export interface ArtistInput {
  name: string;
  sortName?: string;
  musicbrainzId?: string;
}

export interface AlbumInput {
  title: string;
  artistId: number;
  section: Section;
  musicbrainzId?: string;
}

export interface TrackInput {
  path: string;
  fileSize: number;
  fileMtimeMs: number;
  title: string;
  artistId: number;
  albumId: number;
  trackNumber?: number;
  discNumber?: number;
  year?: number;
  durationMs?: number;
  codec?: string;
  container?: string;
  bitrate?: number;
  sampleRate?: number;
  musicbrainzId?: string;
  coverHash?: string;
}

export interface KnownTrack {
  id: number;
  fileSize: number;
  fileMtimeMs: number;
  albumId: number;
  section: Section;
}

interface IdRow {
  id: number;
}

/** Write operations used by the scanner. Callers are responsible for transactions. */
export function createLibraryWriter(db: Db) {
  const stmt = {
    artistByMbid: db.prepare<[string], IdRow>("SELECT id FROM artists WHERE musicbrainz_id = ?"),
    artistByKeyWithoutMbid: db.prepare<[string], IdRow>(
      "SELECT id FROM artists WHERE name_key = ? AND musicbrainz_id IS NULL",
    ),
    // Without an MBID, prefer the artist that has none; otherwise any homonym.
    artistByKey: db.prepare<[string], IdRow>(
      "SELECT id FROM artists WHERE name_key = ? ORDER BY musicbrainz_id IS NOT NULL, id LIMIT 1",
    ),
    setArtistMbid: db.prepare("UPDATE artists SET musicbrainz_id = ? WHERE id = ?"),
    fillArtistSortName: db.prepare(
      "UPDATE artists SET sort_name = ?, sort_key = ? WHERE id = ? AND sort_name IS NULL",
    ),
    insertArtist: db.prepare(
      `INSERT INTO artists (name, name_key, sort_name, sort_key, musicbrainz_id)
       VALUES (?, ?, ?, ?, ?)`,
    ),

    // An album is looked up within its section only (see migration 008).
    albumByMbid: db.prepare<[string, Section], IdRow>(
      "SELECT id FROM albums WHERE musicbrainz_id = ? AND section = ?",
    ),
    albumByKeyWithoutMbid: db.prepare<[number, string, Section], IdRow>(
      `SELECT id FROM albums
       WHERE artist_id = ? AND title_key = ? AND section = ? AND musicbrainz_id IS NULL`,
    ),
    albumByKey: db.prepare<[number, string, Section], IdRow>(
      `SELECT id FROM albums WHERE artist_id = ? AND title_key = ? AND section = ?
       ORDER BY musicbrainz_id IS NOT NULL, id LIMIT 1`,
    ),
    setAlbumMbid: db.prepare("UPDATE albums SET musicbrainz_id = ? WHERE id = ?"),
    setAlbumSection: db.prepare("UPDATE albums SET section = ? WHERE id = ?"),
    insertAlbum: db.prepare(
      `INSERT INTO albums (title, title_key, sort_key, artist_id, section, musicbrainz_id)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ),

    genreByKey: db.prepare<[string], IdRow>("SELECT id FROM genres WHERE name_key = ?"),
    insertGenre: db.prepare("INSERT INTO genres (name, name_key) VALUES (?, ?)"),

    insertTrack: db.prepare(
      `INSERT INTO tracks (path, file_size, file_mtime_ms, title, sort_key, artist_id, album_id,
         track_number, disc_number, year, duration_ms, codec, container, bitrate, sample_rate,
         musicbrainz_id, cover_hash, last_seen_scan, created_at, updated_at)
       VALUES (@path, @fileSize, @fileMtimeMs, @title, @sortKey, @artistId, @albumId,
         @trackNumber, @discNumber, @year, @durationMs, @codec, @container, @bitrate, @sampleRate,
         @musicbrainzId, @coverHash, @scanId, @now, @now)`,
    ),
    updateTrack: db.prepare(
      `UPDATE tracks SET file_size = @fileSize, file_mtime_ms = @fileMtimeMs, title = @title, sort_key = @sortKey,
         artist_id = @artistId, album_id = @albumId, track_number = @trackNumber,
         disc_number = @discNumber, year = @year, duration_ms = @durationMs, codec = @codec,
         container = @container, bitrate = @bitrate, sample_rate = @sampleRate,
         musicbrainz_id = @musicbrainzId, cover_hash = @coverHash, last_seen_scan = @scanId,
         updated_at = @now
       WHERE id = @id`,
    ),
    clearTrackGenres: db.prepare("DELETE FROM track_genres WHERE track_id = ?"),
    insertTrackGenre: db.prepare(
      "INSERT OR IGNORE INTO track_genres (track_id, genre_id) VALUES (?, ?)",
    ),
    markSeen: db.prepare("UPDATE tracks SET last_seen_scan = ? WHERE id = ?"),
    deleteTrack: db.prepare("DELETE FROM tracks WHERE id = ?"),
  };

  function findOrCreateArtist({ name, sortName, musicbrainzId }: ArtistInput): number {
    const key = normalizeKey(name);
    let id: number | undefined;
    if (musicbrainzId) {
      id = stmt.artistByMbid.get(musicbrainzId)?.id;
      if (id === undefined) {
        // An artist first seen without MBID gets it when a tagged file shows up.
        id = stmt.artistByKeyWithoutMbid.get(key)?.id;
        if (id !== undefined) stmt.setArtistMbid.run(musicbrainzId, id);
      }
    } else {
      id = stmt.artistByKey.get(key)?.id;
    }
    if (id === undefined) {
      return Number(
        stmt.insertArtist.run(
          name.trim(),
          key,
          sortName ?? null,
          sortKey(sortName ?? name),
          musicbrainzId ?? null,
        ).lastInsertRowid,
      );
    }
    if (sortName) stmt.fillArtistSortName.run(sortName, sortKey(sortName), id);
    return id;
  }

  function findOrCreateAlbum({ title, artistId, section, musicbrainzId }: AlbumInput): number {
    const key = normalizeKey(title);
    let id: number | undefined;
    if (musicbrainzId) {
      id = stmt.albumByMbid.get(musicbrainzId, section)?.id;
      if (id === undefined) {
        id = stmt.albumByKeyWithoutMbid.get(artistId, key, section)?.id;
        if (id !== undefined) stmt.setAlbumMbid.run(musicbrainzId, id);
      }
    } else {
      id = stmt.albumByKey.get(artistId, key, section)?.id;
    }
    return (
      id ??
      Number(
        stmt.insertAlbum.run(
          title.trim(),
          key,
          sortKey(title),
          artistId,
          section,
          musicbrainzId ?? null,
        ).lastInsertRowid,
      )
    );
  }

  function findOrCreateGenre(name: string): number {
    const key = normalizeKey(name);
    return (
      stmt.genreByKey.get(key)?.id ?? Number(stmt.insertGenre.run(name.trim(), key).lastInsertRowid)
    );
  }

  function setTrackGenres(trackId: number, genres: readonly string[]) {
    stmt.clearTrackGenres.run(trackId);
    for (const genre of genres) {
      stmt.insertTrackGenre.run(trackId, findOrCreateGenre(genre));
    }
  }

  /** Inserts the track, or updates it in place (keeping its id) if `id` is given. */
  function saveTrack(track: TrackInput, genres: readonly string[], scanId: number, id?: number) {
    const params = {
      trackNumber: null,
      discNumber: null,
      year: null,
      durationMs: null,
      codec: null,
      container: null,
      bitrate: null,
      sampleRate: null,
      musicbrainzId: null,
      coverHash: null,
      ...track,
      sortKey: sortKey(track.title),
      scanId,
      now: Date.now(),
    };
    let trackId = id;
    if (trackId === undefined) {
      trackId = Number(stmt.insertTrack.run(params).lastInsertRowid);
    } else {
      stmt.updateTrack.run({ ...params, id: trackId });
    }
    setTrackGenres(trackId, genres);
    return trackId;
  }

  return {
    findOrCreateArtist,
    findOrCreateAlbum,
    saveTrack,

    knownTracks(): Map<string, KnownTrack> {
      const rows = db
        .prepare<[], KnownTrack & { path: string }>(
          `SELECT t.id, t.path, t.file_size AS fileSize, t.file_mtime_ms AS fileMtimeMs,
             t.album_id AS albumId, al.section
           FROM tracks t JOIN albums al ON al.id = t.album_id`,
        )
        .all();
      return new Map(rows.map(({ path, ...rest }) => [path, rest]));
    },

    /**
     * Changes an album of section, keeping its id. Returns false, changing nothing, if that
     * section already has the same album.
     */
    setAlbumSection(albumId: number, section: Section): boolean {
      try {
        stmt.setAlbumSection.run(section, albumId);
        return true;
      } catch (error) {
        if ((error as { code?: string }).code === "SQLITE_CONSTRAINT_UNIQUE") return false;
        throw error;
      }
    },

    markSeen(trackId: number, scanId: number) {
      stmt.markSeen.run(scanId, trackId);
    },

    /** Tracks last seen by an earlier scan (never by a newer, concurrent one). */
    unseenTracks(scanId: number): { id: number; path: string }[] {
      return db
        .prepare<[number], { id: number; path: string }>(
          "SELECT id, path FROM tracks WHERE last_seen_scan < ?",
        )
        .all(scanId);
    },

    /** Ids of the covers some track still uses. */
    usedCovers(): Set<string> {
      return new Set(
        db
          .prepare<[], string>(
            "SELECT DISTINCT cover_hash FROM tracks WHERE cover_hash IS NOT NULL",
          )
          .pluck()
          .all(),
      );
    },

    deleteTrack(trackId: number) {
      stmt.deleteTrack.run(trackId);
    },

    /** Removes albums, artists and genres no longer referenced by any track. */
    deleteOrphans() {
      const albums = db
        .prepare("DELETE FROM albums WHERE id NOT IN (SELECT album_id FROM tracks)")
        .run().changes;
      const artists = db
        .prepare(
          `DELETE FROM artists WHERE id NOT IN (SELECT artist_id FROM tracks)
             AND id NOT IN (SELECT artist_id FROM albums)`,
        )
        .run().changes;
      const genres = db
        .prepare("DELETE FROM genres WHERE id NOT IN (SELECT genre_id FROM track_genres)")
        .run().changes;
      return { albums, artists, genres };
    },
  };
}

export type LibraryWriter = ReturnType<typeof createLibraryWriter>;
