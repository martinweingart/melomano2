import { join } from "node:path";
import { ConfigError, loadConfig } from "./config.js";
import { openDatabase } from "./db/connection.js";
import { migrate } from "./db/migrate.js";
import { migrations } from "./db/migrations/index.js";
import { createApp } from "./http/app.js";

let config: ReturnType<typeof loadConfig>;
try {
  config = loadConfig();
} catch (error) {
  if (error instanceof ConfigError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}

const db = openDatabase(join(config.dataDir, "melomano.db"));
migrate(db, migrations);

const app = createApp({ db, logger: { level: config.logLevel } });

for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, async () => {
    await app.close();
    db.close();
    process.exit(0);
  });
}

await app.listen({ host: config.host, port: config.port });
app.log.info(`Data directory: ${config.dataDir}`);
