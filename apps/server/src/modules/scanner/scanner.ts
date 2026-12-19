import { sep } from "node:path";
import type { ScanStats, ScanStatus, Section } from "../../api-types.js";
import type { Db } from "../../db/connection.js";
import { createArtworkStore } from "../artwork/store.js";
import { createLibraryWriter, type KnownTrack, type LibraryWriter } from "../library/repository.js";
import { type MusicRoot, rootOf } from "../library/roots.js";
import { acquireScanLock, isScanRunning } from "./lock.js";
import { readTrackTags, type TrackTags } from "./metadata.js";
import { type AudioFile, walkAudioFiles } from "./walk.js";

const PARSE_CONCURRENCY = 4;
const WRITE_BATCH_SIZE = 500;

export interface ScanLogger {
  info(message: string): void;
  warn(message: string): void;
}

interface FoundFile extends AudioFile {
  section: Section;
}

interface Parsed {
  file: FoundFile;
  tags: Omit<TrackTags, "cover">;
  coverHash?: string;
  known?: KnownTrack;
}

export async function scanLibrary(
  db: Db,
  dataDir: string,
  roots: readonly MusicRoot[],
  log: ScanLogger,
): Promise<ScanStats> {
  const startedAt = Date.now();
  const library = createLibraryWriter(db);
  const artwork = createArtworkStore(dataDir);
  const scanId = Number(
    db.prepare("INSERT INTO scans (started_at, status) VALUES (?, 'running')").run(startedAt)
      .lastInsertRowid,
  );
  const stats: ScanStats = {
    files: 0,
    added: 0,
    updated: 0,
    unchanged: 0,
    removed: 0,
    errors: 0,
    durationMs: 0,
  };

  try {
    const known = library.knownTracks();
    const misplaced = db.transaction(() => updateSections(library, known, roots))();
    const rootDirs = new Set(roots.map((root) => root.dir));
    const unreadable: string[] = [];
    const toParse: FoundFile[] = [];
    const unchangedIds: number[] = [];

    for (const { dir, section } of roots) {
      log.info(`Scanning ${dir}`);
      const onUnreadable = (path: string, error: unknown) => {
        unreadable.push(path);
        log.warn(`Cannot read ${path} (its tracks are kept): ${errorMessage(error)}`);
      };
      for await (const file of walkAudioFiles(dir, onUnreadable, rootDirs)) {
        stats.files++;
        const existing = known.get(file.path);
        if (
          existing &&
          existing.fileSize === file.size &&
          existing.fileMtimeMs === file.mtimeMs &&
          !misplaced.has(file.path)
        ) {
          unchangedIds.push(existing.id);
        } else {
          toParse.push({ ...file, section });
        }
      }
    }
    stats.unchanged = unchangedIds.length;
    log.info(`Found ${stats.files} audio files, ${toParse.length} new or changed`);

    db.transaction(() => {
      for (const id of unchangedIds) library.markSeen(id, scanId);
    })();

    let pending: Parsed[] = [];
    const flush = db.transaction((batch: Parsed[]) => {
      for (const { file, tags, coverHash, known } of batch) {
        saveParsed(library, file, tags, coverHash, scanId, known?.id);
        if (known) stats.updated++;
        else stats.added++;
      }
    });

    let parsed = 0;
    await forEachConcurrent(toParse, PARSE_CONCURRENCY, async (file) => {
      const existing = known.get(file.path);
      try {
        // The cover is written right away so batches do not hold images in memory.
        const { cover, ...tags } = await readTrackTags(file.path);
        const coverHash = cover && (await artwork.save(cover));
        pending.push({ file, tags, coverHash, known: existing });
      } catch (error) {
        stats.errors++;
        log.warn(`Cannot parse ${file.path}: ${errorMessage(error)}`);
        // Keep previously scanned data; the file will be retried next scan.
        if (existing) library.markSeen(existing.id, scanId);
      }
      parsed++;
      if (pending.length >= WRITE_BATCH_SIZE) {
        flush(pending);
        pending = [];
      }
      if (parsed % WRITE_BATCH_SIZE === 0) log.info(`Parsed ${parsed}/${toParse.length}`);
    });
    flush(pending);

    const isProtected = (path: string) =>
      unreadable.some((dir) => path === dir || path.startsWith(dir + sep));
    const toDelete = library.unseenTracks(scanId).filter((t) => !isProtected(t.path));
    db.transaction(() => {
      for (const track of toDelete) library.deleteTrack(track.id);
      library.deleteOrphans();
    })();
    stats.removed = toDelete.length;
    await artwork.removeUnused(library.usedCovers());

    stats.durationMs = Date.now() - startedAt;
    finishScan(db, scanId, "completed", stats);
    return stats;
  } catch (error) {
    stats.durationMs = Date.now() - startedAt;
    finishScan(db, scanId, "failed", stats);
    throw error;
  }
}

/**
 * Puts the known albums in the section of the folder they are in, which changes when the
 * folders are configured differently. An album keeps its id if all of it changes to a
 * section that does not have it. Returns the paths of the other tracks in a wrong section,
 * which have to be read again to find their album.
 */
function updateSections(
  library: LibraryWriter,
  known: Map<string, KnownTrack>,
  roots: readonly MusicRoot[],
): Set<string> {
  const albums = new Map<number, { path: string; from: Section; to: Section }[]>();
  for (const [path, { albumId, section }] of known) {
    const root = rootOf(roots, path);
    // Outside every folder: the scan deletes it.
    if (!root) continue;
    const tracks = albums.get(albumId) ?? [];
    tracks.push({ path, from: section, to: root.section });
    albums.set(albumId, tracks);
  }
  const misplaced = new Set<string>();
  for (const [albumId, tracks] of albums) {
    const wrong = tracks.filter((track) => track.from !== track.to);
    const to = wrong[0]?.to;
    if (to === undefined) continue;
    const whole = tracks.every((track) => track.to === to);
    if (whole && library.setAlbumSection(albumId, to)) continue;
    for (const track of wrong) misplaced.add(track.path);
  }
  return misplaced;
}

function saveParsed(
  library: LibraryWriter,
  file: FoundFile,
  tags: Omit<TrackTags, "cover">,
  coverHash: string | undefined,
  scanId: number,
  existingId?: number,
) {
  const artistId = library.findOrCreateArtist({
    name: tags.artist,
    sortName: tags.artistSort,
    musicbrainzId: tags.artistMbid,
  });
  const albumArtistId =
    tags.albumArtist === tags.artist
      ? artistId
      : library.findOrCreateArtist({
          name: tags.albumArtist,
          sortName: tags.albumArtistSort,
          musicbrainzId: tags.albumArtistMbid,
        });
  const albumId = library.findOrCreateAlbum({
    title: tags.album,
    artistId: albumArtistId,
    section: file.section,
    musicbrainzId: tags.albumMbid,
  });
  library.saveTrack(
    {
      path: file.path,
      fileSize: file.size,
      fileMtimeMs: file.mtimeMs,
      title: tags.title,
      artistId,
      albumId,
      trackNumber: tags.trackNumber,
      discNumber: tags.discNumber,
      year: tags.year,
      durationMs: tags.durationMs,
      codec: tags.codec,
      container: tags.container,
      bitrate: tags.bitrate,
      sampleRate: tags.sampleRate,
      musicbrainzId: tags.recordingMbid,
      coverHash,
    },
    tags.genres,
    scanId,
    existingId,
  );
}

function finishScan(db: Db, scanId: number, status: "completed" | "failed", stats: ScanStats) {
  db.prepare("UPDATE scans SET finished_at = ?, status = ?, stats = ? WHERE id = ?").run(
    Date.now(),
    status,
    JSON.stringify(stats),
    scanId,
  );
}

async function forEachConcurrent<T>(
  items: readonly T[],
  concurrency: number,
  fn: (item: T) => Promise<void>,
) {
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const item = items[next++] as T;
      await fn(item);
    }
  };
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, worker));
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/**
 * Takes the scan lock and runs a scan. Throws ScanInProgressError synchronously if
 * another scan (from the server or the CLI) is running.
 */
export function startScan(
  db: Db,
  dataDir: string,
  roots: readonly MusicRoot[],
  log: ScanLogger,
): Promise<ScanStats> {
  const release = acquireScanLock(dataDir);
  try {
    // Holding the lock, any scan still marked as running was interrupted.
    db.prepare("UPDATE scans SET status = 'failed', finished_at = ? WHERE status = 'running'").run(
      Date.now(),
    );
    return scanLibrary(db, dataDir, roots, log).finally(release);
  } catch (error) {
    release();
    throw error;
  }
}

export function getScanStatus(db: Db, dataDir: string): ScanStatus {
  const row = db
    .prepare<
      [],
      {
        id: number;
        status: "running" | "completed" | "failed";
        startedAt: number;
        finishedAt: number | null;
        stats: string | null;
      }
    >(
      `SELECT id, status, started_at AS startedAt, finished_at AS finishedAt, stats
       FROM scans ORDER BY id DESC LIMIT 1`,
    )
    .get();
  return {
    running: isScanRunning(dataDir),
    lastScan: row
      ? { ...row, stats: row.stats ? (JSON.parse(row.stats) as ScanStats) : null }
      : null,
  };
}
