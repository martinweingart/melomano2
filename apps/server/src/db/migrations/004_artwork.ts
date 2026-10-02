import type { Migration } from "../migrate.js";

export default {
  version: 4,
  name: "artwork",
  sql: `
    -- SHA-1 of the embedded cover, stored as DATA_DIR/artwork/<hash>; an album's cover is
    -- derived from its tracks (decision 0006).
    ALTER TABLE tracks ADD COLUMN cover_hash TEXT;
    -- Tracks scanned before this migration were read without their covers: an impossible
    -- mtime makes the next scan read every file again (keeping track ids).
    UPDATE tracks SET file_mtime_ms = -1;
  `,
} satisfies Migration;
