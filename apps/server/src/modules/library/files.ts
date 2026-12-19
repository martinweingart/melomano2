import { randomUUID } from "node:crypto";
import { access, cp, lstat, mkdir, readdir, rename, rm, rmdir } from "node:fs/promises";
import { basename, dirname, join, relative, sep } from "node:path";
import { walkAudioFiles } from "../scanner/walk.js";
import { isInside, type MusicRoot } from "./roots.js";

/** Deleted albums, in each music folder. It is hidden, so the scanner skips it. */
const TRASH_DIR = ".melomano-trash";
const TRASH_DAYS = 30;
/** <time of the deletion>-<album id>: the purge only deletes folders with such a name. */
const TRASH_ENTRY = /^(\d{13})-\d+$/;

/** A file or a whole folder to move. */
export interface Move {
  from: string;
  to: string;
}

export class DestinationExistsError extends Error {
  constructor(path: string) {
    super(`${basename(path)} already exists in the destination folder`);
  }
}

export async function exists(path: string): Promise<boolean> {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

/** Throws if a music folder is not there, e.g. because its disk is unmounted. */
export const checkRoot = (root: MusicRoot) => access(root.dir);

/**
 * What to move so that these files (all of them under `root`) change place: whole folders
 * when they only have audio of these files, so the images and booklets go along, and
 * single files otherwise.
 */
export async function filesAndFolders(
  root: MusicRoot,
  roots: readonly MusicRoot[],
  files: readonly string[],
): Promise<string[]> {
  const wanted = new Set(files);

  async function split(paths: readonly string[]): Promise<string[]> {
    const [first] = paths;
    if (first === undefined) return [];
    let dir = dirname(first);
    while (!paths.every((path) => isInside(path, dir))) dir = dirname(dir);
    if (dir !== root.dir && (await hasOnly(dir))) return [dir];

    const result: string[] = [];
    const bySubdir = new Map<string, string[]>();
    for (const path of paths) {
      const [child = "", ...rest] = relative(dir, path).split(sep);
      if (rest.length === 0) result.push(path);
      else bySubdir.set(child, [...(bySubdir.get(child) ?? []), path]);
    }
    for (const group of bySubdir.values()) result.push(...(await split(group)));
    return result;
  }

  async function hasOnly(dir: string): Promise<boolean> {
    if (roots.some((other) => isInside(other.dir, dir))) return false;
    let readable = true;
    const onUnreadable = () => {
      readable = false;
    };
    for await (const file of walkAudioFiles(dir, onUnreadable)) {
      if (!wanted.has(file.path)) return false;
    }
    return readable;
  }

  return split(files);
}

/** Runs every move or, if one fails, undoes the ones already done and throws. */
export async function moveAll(moves: readonly Move[]): Promise<void> {
  const done: Move[] = [];
  try {
    for (const move of moves) {
      await moveOne(move);
      done.push(move);
    }
  } catch (error) {
    await undo(done);
    throw error;
  }
}

export async function undo(moves: readonly Move[]): Promise<void> {
  for (const { from, to } of moves.toReversed()) await moveOne({ from: to, to: from });
}

async function moveOne({ from, to }: Move): Promise<void> {
  // rename() would replace an existing file.
  if (await exists(to)) throw new DestinationExistsError(to);
  const created = await mkdir(dirname(to), { recursive: true });
  try {
    try {
      await rename(from, to);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EXDEV") throw error;
      await moveAcrossDisks(from, to);
    }
  } catch (error) {
    // Do not leave behind the folders made for it, which are empty.
    if (created) await removeEmptyDirs(dirname(to), dirname(created));
    throw error;
  }
}

/**
 * Copies and then deletes, with hidden names for whatever is half done, so a scan never
 * sees it. The original is only deleted once the copy is complete and in its place.
 */
async function moveAcrossDisks(from: string, to: string): Promise<void> {
  const copy = join(dirname(to), `.melomano-${randomUUID()}`);
  const old = join(dirname(from), `.melomano-${randomUUID()}`);
  try {
    await cp(from, copy, { recursive: true, preserveTimestamps: true, errorOnExist: true });
    await rename(from, old);
  } catch (error) {
    await rm(copy, { recursive: true, force: true });
    throw error;
  }
  try {
    await rename(copy, to);
  } catch (error) {
    await rename(old, from);
    await rm(copy, { recursive: true, force: true });
    throw error;
  }
  // The album is already in its new place: what cannot be deleted stays hidden.
  await rm(old, { recursive: true, force: true }).catch(() => {});
}

/** Deletes the folders left empty from `dir` up to `top`, without including it. */
export async function removeEmptyDirs(dir: string, top: string): Promise<void> {
  for (let current = dir; isInside(current, top); current = dirname(current)) {
    try {
      await rmdir(current);
    } catch {
      return;
    }
  }
}

/** Where a deletion leaves its files: with the path they had, to put them back by hand. */
export const trashEntry = (root: MusicRoot, albumId: number) =>
  join(root.dir, TRASH_DIR, `${Date.now()}-${albumId}`);

/** Deletes for good what has been in the trash for more than 30 days. */
export async function purgeTrash(roots: readonly MusicRoot[]): Promise<number> {
  const limit = Date.now() - TRASH_DAYS * 24 * 60 * 60 * 1000;
  let purged = 0;
  for (const root of roots) {
    const trash = join(root.dir, TRASH_DIR);
    // No trash yet, or an unmounted disk.
    const names = await readdir(trash).catch(() => []);
    for (const name of names) {
      const time = TRASH_ENTRY.exec(name)?.[1];
      if (time === undefined || Number(time) > limit) continue;
      await rm(join(trash, name), { recursive: true, force: true });
      purged++;
    }
  }
  return purged;
}
