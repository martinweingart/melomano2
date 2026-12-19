import { join } from "node:path";
import { loadConfigOrExit } from "./config.js";
import { openDatabase } from "./db/connection.js";
import { migrate } from "./db/migrate.js";
import { migrations } from "./db/migrations/index.js";
import { createApp } from "./http/app.js";
import { DEFAULT_WEB_DIR } from "./http/web.js";
import { purgeTrash } from "./modules/library/files.js";

const config = loadConfigOrExit();

const db = openDatabase(join(config.dataDir, "melomano.db"));
migrate(db, migrations);

const app = createApp({ config, db, logger: { level: config.logLevel }, webDir: DEFAULT_WEB_DIR });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}

await app.listen({ host: config.host, port: config.port });
app.log.info(`Data directory: ${config.dataDir}`);

// Deleted albums leave the trash for good after 30 days, checked at start and once a day.
const purge = () =>
  purgeTrash(config.musicRoots).then(
    (count) => count > 0 && app.log.info(`Trash: ${count} old deletions purged`),
    (error) => app.log.error(error, "Could not purge the trash"),
  );
void purge();
setInterval(purge, 24 * 60 * 60 * 1000).unref();
