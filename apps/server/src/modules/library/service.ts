import { dirname, join, relative, sep } from "node:path";
import type { Section } from "../../api-types.js";
import type { Config } from "../../config.js";
import type { Db } from "../../db/connection.js";
import { HttpError, notFound } from "../../http/errors.js";
import { acquireScanLock, ScanInProgressError } from "../scanner/lock.js";
import {
  checkRoot,
  DestinationExistsError,
  exists,
  filesAndFolders,
  type Move,
  moveAll,
  removeEmptyDirs,
  trashEntry,
  undo,
} from "./files.js";
import { createLibraryWriter } from "./repository.js";
import { type MusicRoot, rootOf } from "./roots.js";

/** Where an album can be moved to. Albums get on trial only by being copied to its folder. */
export type CatalogSection = Exclude<Section, "trial">;

interface AlbumRow {
  artistId: number;
  titleKey: string;
  musicbrainzId: string | null;
  section: Section;
}

interface TrackFile {
  id: number;
  path: string;
}

/**
 * Moves and deletes albums together with their files (decision 0012). Both hold the scan
 * lock, so a scan never sees them half done. Files go first and the database after, and
 * if the database fails the files go back.
 */
export function createAlbumManager(db: Db, config: Config) {
  const library = createLibraryWriter(db);
  const roots = config.musicRoots;

  const getAlbum = db.prepare<[number], AlbumRow>(
    `SELECT artist_id AS artistId, title_key AS titleKey, musicbrainz_id AS musicbrainzId, section
     FROM albums WHERE id = ?`,
  );
  const sameAlbum = db.prepare<[AlbumRow]>(
    `SELECT 1 FROM albums WHERE section = @section AND
       ((musicbrainz_id IS NULL AND @musicbrainzId IS NULL
         AND artist_id = @artistId AND title_key = @titleKey)
        OR musicbrainz_id = @musicbrainzId)`,
  );
  const getFiles = db.prepare<[number], TrackFile>(
    "SELECT id, path FROM tracks WHERE album_id = ?",
  );
  const setPath = db.prepare("UPDATE tracks SET path = ? WHERE id = ?");

  /** The album's files by music folder, after checking that all the folders are there. */
  async function filesByRoot(albumId: number): Promise<Map<MusicRoot, TrackFile[]>> {
    const result = new Map<MusicRoot, TrackFile[]>();
    for (const file of getFiles.all(albumId)) {
      const root = rootOf(roots, file.path);
      if (!root) throw unavailable("The album is not in any of the configured folders");
      const files = result.get(root) ?? [];
      files.push(file);
      result.set(root, files);
    }
    for (const root of result.keys()) {
      await checkRoot(root).catch(() => {
        throw unavailable("The folder of the album cannot be read");
      });
    }
    return result;
  }

  async function plan(
    files: Map<MusicRoot, TrackFile[]>,
    destination: (root: MusicRoot) => string,
  ): Promise<Move[]> {
    const moves: Move[] = [];
    for (const [root, tracks] of files) {
      const paths = tracks.map((track) => track.path);
      for (const from of await filesAndFolders(root, roots, paths)) {
        moves.push({ from, to: join(destination(root), relative(root.dir, from)) });
      }
    }
    return moves;
  }

  /** Moves the files and then runs `save` in a transaction. */
  async function run(moves: readonly Move[], save: () => void) {
    await moveAll(moves);
    try {
      db.transaction(save)();
    } catch (error) {
      await undo(moves);
      throw error;
    }
    for (const { from } of moves) {
      const root = rootOf(roots, from);
      if (root) await removeEmptyDirs(dirname(from), root.dir);
    }
  }

  return {
    /** Moves an album's files to the folder of another section. Every id stays the same. */
    move: (albumId: number, section: CatalogSection) =>
      withLock(config.dataDir, async () => {
        const album = getAlbum.get(albumId) ?? notFound("Album", albumId);
        if (album.section === section) return;
        const target = roots.find((root) => root.section === section);
        if (!target) {
          throw new HttpError(409, "section_not_configured", `There is no folder for ${section}`);
        }
        if (sameAlbum.get({ ...album, section })) {
          throw new HttpError(409, "album_exists", `The album is already in ${section}`);
        }
        const files = await filesByRoot(albumId);
        const tracks = [...files.values()].flat();
        for (const { path } of tracks) {
          if (!(await exists(path))) {
            throw unavailable("Some files of the album are missing: scan the library first");
          }
        }
        const moves = await plan(files, () => target.dir);
        await run(moves, () => {
          for (const { id, path } of tracks) setPath.run(newPath(moves, path), id);
          if (!library.setAlbumSection(albumId, section)) throw new Error("Album already there");
        });
      }),

    /** Deletes an album. Its files go to the trash of their folder for 30 days. */
    remove: (albumId: number) =>
      withLock(config.dataDir, async () => {
        if (!getAlbum.get(albumId)) notFound("Album", albumId);
        const files = await filesByRoot(albumId);
        const tracks = [...files.values()].flat();
        const present = new Map<MusicRoot, TrackFile[]>();
        for (const [root, group] of files) {
          const found: TrackFile[] = [];
          for (const file of group) if (await exists(file.path)) found.push(file);
          present.set(root, found);
        }
        const moves = await plan(present, (root) => trashEntry(root, albumId));
        await run(moves, () => {
          for (const { id } of tracks) library.deleteTrack(id);
          library.deleteOrphans();
        });
      }),
  };
}

function newPath(moves: readonly Move[], path: string): string {
  const move = moves.find(({ from }) => path === from || path.startsWith(from + sep));
  if (!move) throw new Error(`No move for ${path}`);
  return move.to + path.slice(move.from.length);
}

const unavailable = (message: string) => new HttpError(409, "files_unavailable", message);

/** Runs a change of files holding the scan lock, with errors the client can show. */
async function withLock(dataDir: string, change: () => Promise<void>): Promise<void> {
  let release: () => void;
  try {
    release = acquireScanLock(dataDir);
  } catch (error) {
    if (error instanceof ScanInProgressError) {
      throw new HttpError(409, "scan_in_progress", error.message);
    }
    throw error;
  }
  try {
    await change();
  } catch (error) {
    if (error instanceof DestinationExistsError) {
      throw new HttpError(409, "destination_exists", error.message);
    }
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EACCES" || code === "EPERM" || code === "EROFS") {
      throw new HttpError(409, "not_writable", "The server cannot write to its music folders");
    }
    if (code === "ENOSPC") {
      throw new HttpError(409, "disk_full", "There is not enough space in the destination folder");
    }
    throw error;
  } finally {
    release();
  }
}
