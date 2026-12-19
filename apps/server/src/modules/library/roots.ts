import { sep } from "node:path";
import type { Section } from "../../api-types.js";

/** A configured music folder and the section of the albums in it. */
export interface MusicRoot {
  /** Absolute path. */
  dir: string;
  section: Section;
}

export const isInside = (path: string, dir: string) =>
  path.startsWith(dir.endsWith(sep) ? dir : dir + sep);

/** The root a file belongs to: the deepest one, as a root can be inside another. */
export function rootOf(roots: readonly MusicRoot[], path: string): MusicRoot | undefined {
  let found: MusicRoot | undefined;
  for (const root of roots) {
    if (isInside(path, root.dir) && root.dir.length > (found?.dir.length ?? -1)) found = root;
  }
  return found;
}
