import { opendir, stat } from "node:fs/promises";
import { extname, join } from "node:path";

export const AUDIO_EXTENSIONS = new Set([
  ".mp3",
  ".flac",
  ".m4a",
  ".mp4",
  ".aac",
  ".ogg",
  ".oga",
  ".opus",
  ".wav",
]);

export interface AudioFile {
  path: string;
  size: number;
  mtimeMs: number;
}

/**
 * Yields every audio file under `dir`. Hidden entries and symlinks are skipped.
 * Directories that cannot be read are reported through `onUnreadable` so the
 * scanner does not treat their contents as deleted. Folders in `skip` are left out.
 */
export async function* walkAudioFiles(
  dir: string,
  onUnreadable: (dir: string, error: unknown) => void,
  skip: ReadonlySet<string> = new Set(),
): AsyncGenerator<AudioFile> {
  let entries: Awaited<ReturnType<typeof opendir>>;
  try {
    entries = await opendir(dir);
  } catch (error) {
    onUnreadable(dir, error);
    return;
  }

  const subdirs: string[] = [];
  try {
    for await (const entry of entries) {
      if (entry.name.startsWith(".")) continue;
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!skip.has(path)) subdirs.push(path);
      } else if (entry.isFile() && AUDIO_EXTENSIONS.has(extname(entry.name).toLowerCase())) {
        try {
          const info = await stat(path);
          yield { path, size: info.size, mtimeMs: Math.trunc(info.mtimeMs) };
        } catch (error) {
          onUnreadable(path, error);
        }
      }
    }
  } catch (error) {
    // Failed halfway through the listing: files not yet yielded must not be deleted.
    onUnreadable(dir, error);
  }

  for (const subdir of subdirs) {
    yield* walkAudioFiles(subdir, onUnreadable, skip);
  }
}
