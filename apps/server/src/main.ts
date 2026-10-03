import { join } from "node:path";
import { loadConfigOrExit } from "./config.js";
import { openDatabase } from "./db/connection.js";
import { migrate } from "./db/migrate.js";
import { migrations } from "./db/migrations/index.js";
import { createApp } from "./http/app.js";
import { DEFAULT_WEB_DIR } from "./http/web.js";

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
