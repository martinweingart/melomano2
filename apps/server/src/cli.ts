import { join } from "node:path";
import { parseArgs } from "node:util";
import { loadConfigOrExit } from "./config.js";
import { openDatabase } from "./db/connection.js";
import { migrate } from "./db/migrate.js";
import { migrations } from "./db/migrations/index.js";
import { ScanInProgressError } from "./modules/scanner/lock.js";
import { startScan } from "./modules/scanner/scanner.js";

const USAGE = `Usage: melomano <command>

Commands:
  scan    Scan the MELOMANO_*_DIRS folders and update the library`;

const { positionals } = parseArgs({ allowPositionals: true });
const [command] = positionals;

if (command !== "scan") {
  console.error(USAGE);
  process.exit(1);
}

const config = loadConfigOrExit();
if (config.musicRoots.length === 0) {
  console.error(
    "MELOMANO_MUSIC_DIRS, MELOMANO_CLASSICAL_DIRS and MELOMANO_TRIAL_DIRS are empty: set at least one folder to scan.",
  );
  process.exit(1);
}

const db = openDatabase(join(config.dataDir, "melomano.db"));
try {
  migrate(db, migrations);
  const stats = await startScan(db, config.dataDir, config.musicRoots, {
    info: (message) => console.log(message),
    warn: (message) => console.warn(`warning: ${message}`),
  });
  console.log(
    `Done: ${stats.files} files in ${(stats.durationMs / 1000).toFixed(1)}s — ` +
      `${stats.added} added, ${stats.updated} updated, ${stats.removed} removed, ` +
      `${stats.unchanged} unchanged, ${stats.errors} errors`,
  );
} catch (error) {
  if (!(error instanceof ScanInProgressError)) throw error;
  console.error(`${error.message}. Try again when it finishes.`);
  process.exitCode = 1;
} finally {
  db.close();
}
