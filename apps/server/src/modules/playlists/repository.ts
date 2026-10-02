import type { Db } from "../../db/connection.js";
import { createLibraryQueries, type TrackSummary, trackCover } from "../library/queries.js";

export interface PlaylistSummary {
  id: number;
  name: string;
  description: string | null;
  trackCount: number;
  durationMs: number;
  /** Cover of the first track that has one. */
  coverId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface PlaylistItem {
  /** Id of the entry, not of the track: the same track can appear more than once. */
  id: number;
  addedAt: number;
  track: TrackSummary;
}

export interface PlaylistDetail extends PlaylistSummary {
  items: PlaylistItem[];
}

export interface PlaylistInput {
  name: string;
  description: string | null;
}

const SUMMARY_COLUMNS = `
  p.id, p.name, p.description,
  (SELECT count(*) FROM playlist_tracks WHERE playlist_id = p.id) AS trackCount,
  (SELECT coalesce(sum(t.duration_ms), 0) FROM playlist_tracks pt
   JOIN tracks t ON t.id = pt.track_id WHERE pt.playlist_id = p.id) AS durationMs,
  (SELECT ${trackCover("t")} FROM playlist_tracks pt JOIN tracks t ON t.id = pt.track_id
   WHERE pt.playlist_id = p.id AND ${trackCover("t")} IS NOT NULL
   ORDER BY pt.position, pt.id LIMIT 1) AS coverId,
  p.created_at AS createdAt, p.updated_at AS updatedAt`;

/**
 * Playlists and their entries. Entries are kept in order by an explicit `position`,
 * renumbered 0..n-1 on every change. Methods that change a playlist return its new
 * detail, or undefined if it does not exist.
 */
export function createPlaylistRepository(db: Db) {
  const library = createLibraryQueries(db);

  const stmt = {
    summary: db.prepare<[number], PlaylistSummary>(
      `SELECT ${SUMMARY_COLUMNS} FROM playlists p WHERE p.id = ?`,
    ),
    all: db.prepare<[], PlaylistSummary>(`SELECT ${SUMMARY_COLUMNS} FROM playlists p`),
    items: db.prepare<[number], { id: number; trackId: number; addedAt: number }>(
      `SELECT id, track_id AS trackId, added_at AS addedAt FROM playlist_tracks
       WHERE playlist_id = ? ORDER BY position, id`,
    ),
    insert: db.prepare(
      "INSERT INTO playlists (name, description, created_at, updated_at) VALUES (?, ?, ?, ?)",
    ),
    update: db.prepare(
      "UPDATE playlists SET name = ?, description = ?, updated_at = ? WHERE id = ?",
    ),
    touch: db.prepare("UPDATE playlists SET updated_at = ? WHERE id = ?"),
    delete: db.prepare("DELETE FROM playlists WHERE id = ?"),
    insertItem: db.prepare(
      `INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at)
       VALUES (?, ?, ?, ?)`,
    ),
    deleteItem: db.prepare("DELETE FROM playlist_tracks WHERE id = ? AND playlist_id = ?"),
    setPosition: db.prepare("UPDATE playlist_tracks SET position = ? WHERE id = ?"),
    exists: db.prepare<[number], number>("SELECT 1 FROM playlists WHERE id = ?").pluck(),
    trackExists: db.prepare<[number], number>("SELECT 1 FROM tracks WHERE id = ?").pluck(),
  };

  function get(id: number): PlaylistDetail | undefined {
    const summary = stmt.summary.get(id);
    if (!summary) return undefined;
    const rows = stmt.items.all(id);
    const tracks = library.tracksByIds(rows.map((row) => row.trackId));
    return {
      ...summary,
      // Tracks cannot be missing: deleting a track deletes its entries (ON DELETE CASCADE).
      items: rows.map((row, i) => ({
        id: row.id,
        addedAt: row.addedAt,
        track: tracks[i] as TrackSummary,
      })),
    };
  }

  /** Item ids in order, or undefined if the playlist does not exist. */
  function itemIds(playlistId: number): number[] | undefined {
    if (stmt.exists.get(playlistId) === undefined) return undefined;
    return stmt.items.all(playlistId).map((row) => row.id);
  }

  /** Stores `ids` as the playlist's order and marks it as updated. */
  function saveOrder(playlistId: number, ids: number[]) {
    for (const [position, id] of ids.entries()) stmt.setPosition.run(position, id);
    stmt.touch.run(Date.now(), playlistId);
  }

  /** Clamps a requested position to 0..length (out of range means "at the end"). */
  const clamp = (position: number | undefined, length: number) =>
    Math.min(position ?? length, length);

  return {
    get,

    /** All playlists, alphabetically. */
    list(): PlaylistSummary[] {
      const collator = new Intl.Collator(undefined, { sensitivity: "base" });
      return stmt.all.all().sort((a, b) => collator.compare(a.name, b.name) || a.id - b.id);
    },

    create({ name, description }: PlaylistInput): PlaylistDetail {
      const now = Date.now();
      const id = Number(stmt.insert.run(name, description, now, now).lastInsertRowid);
      return get(id) as PlaylistDetail;
    },

    update(id: number, { name, description }: PlaylistInput): PlaylistDetail | undefined {
      if (stmt.update.run(name, description, Date.now(), id).changes === 0) return undefined;
      return get(id);
    },

    delete(id: number): boolean {
      return stmt.delete.run(id).changes > 0;
    },

    /** Id of the first track that does not exist, to validate input before adding. */
    missingTrack(trackIds: readonly number[]): number | undefined {
      return trackIds.find((id) => stmt.trackExists.get(id) === undefined);
    },

    /** Track ids of an album in playing order, or undefined if it does not exist. */
    albumTrackIds(albumId: number): number[] | undefined {
      if (!library.getAlbum(albumId)) return undefined;
      return library
        .listTracks({ limit: -1, offset: 0, sort: "album", albumId })
        .items.map((track) => track.id);
    },

    /** Inserts the tracks, in the given order, at `position` (default: at the end). */
    addTracks: db.transaction(
      (playlistId: number, trackIds: readonly number[], position?: number) => {
        const ids = itemIds(playlistId);
        if (!ids) return undefined;
        const now = Date.now();
        const added = trackIds.map((trackId) =>
          Number(stmt.insertItem.run(playlistId, trackId, 0, now).lastInsertRowid),
        );
        ids.splice(clamp(position, ids.length), 0, ...added);
        saveOrder(playlistId, ids);
        return get(playlistId);
      },
    ),

    /** Moves an entry so it ends up at `position`. Returns null if the entry does not exist. */
    moveItem: db.transaction((playlistId: number, itemId: number, position: number) => {
      const ids = itemIds(playlistId);
      if (!ids) return undefined;
      const from = ids.indexOf(itemId);
      if (from === -1) return null;
      ids.splice(from, 1);
      ids.splice(clamp(position, ids.length), 0, itemId);
      saveOrder(playlistId, ids);
      return get(playlistId);
    }),

    /** Removes an entry. Returns null if the entry does not exist. */
    removeItem: db.transaction((playlistId: number, itemId: number) => {
      if (stmt.exists.get(playlistId) === undefined) return undefined;
      if (stmt.deleteItem.run(itemId, playlistId).changes === 0) return null;
      saveOrder(playlistId, itemIds(playlistId) ?? []);
      return get(playlistId);
    }),
  };
}
