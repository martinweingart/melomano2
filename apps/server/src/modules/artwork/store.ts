import { createHash, randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readdir, rename, unlink, writeFile } from "node:fs/promises";
import { join } from "node:path";

export const COVER_ID_PATTERN = "^[0-9a-f]{40}$";
const COVER_ID = new RegExp(COVER_ID_PATTERN);

/** Detects the image formats browsers and Android can display, by their magic bytes. */
export function imageType(data: Uint8Array): string | undefined {
  const starts = (bytes: number[], at = 0) => bytes.every((byte, i) => data[at + i] === byte);
  if (starts([0xff, 0xd8, 0xff])) return "image/jpeg";
  if (starts([0x89, 0x50, 0x4e, 0x47])) return "image/png";
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return "image/webp";
  if (starts([0x47, 0x49, 0x46, 0x38])) return "image/gif";
  return undefined;
}

/**
 * Cover images, stored once per distinct content as DATA_DIR/artwork/<sha1>. The hash is
 * the cover id: a file never changes, so clients can cache it forever.
 */
export function createArtworkStore(dataDir: string) {
  const dir = join(dataDir, "artwork");
  // Covers written by this store, so the many tracks of an album hit the disk once.
  const saving = new Map<string, Promise<void>>();

  async function write(file: string, data: Uint8Array) {
    if (existsSync(file)) return;
    await mkdir(dir, { recursive: true });
    // Write then rename, so a cover is never served half-written.
    const tmp = `${file}.${randomUUID()}.tmp`;
    await writeFile(tmp, data);
    await rename(tmp, file);
  }

  return {
    path: (id: string) => join(dir, id),

    /** Stores the image and returns its id, or undefined if it is not a supported image. */
    async save(data: Uint8Array): Promise<string | undefined> {
      if (!imageType(data)) return undefined;
      const id = createHash("sha1").update(data).digest("hex");
      let pending = saving.get(id);
      if (!pending) {
        pending = write(join(dir, id), data);
        saving.set(id, pending);
        pending.catch(() => saving.delete(id));
      }
      await pending;
      return id;
    },

    /** Deletes the covers not in `used` (and leftovers of interrupted writes). */
    async removeUnused(used: ReadonlySet<string>): Promise<number> {
      let names: string[];
      try {
        names = await readdir(dir);
      } catch {
        return 0;
      }
      const unused = names.filter(
        (name) => (COVER_ID.test(name) && !used.has(name)) || name.endsWith(".tmp"),
      );
      for (const name of unused) {
        await unlink(join(dir, name));
        saving.delete(name);
      }
      return unused.length;
    },
  };
}

export type ArtworkStore = ReturnType<typeof createArtworkStore>;
