import type { FastifyInstance } from "fastify";
import type { Config } from "../../config.js";
import type { Db } from "../../db/connection.js";
import { HttpError } from "../../http/errors.js";
import { ScanInProgressError } from "./lock.js";
import { getScanStatus, startScan } from "./scanner.js";

export function registerScanRoutes(app: FastifyInstance, db: Db, config: Config) {
  app.post("/api/scan", async (_request, reply) => {
    if (config.musicRoots.length === 0) {
      throw new HttpError(
        409,
        "no_music_dirs",
        "No music folder is configured (MELOMANO_MUSIC_DIRS)",
      );
    }
    let scan: Promise<unknown>;
    try {
      scan = startScan(db, config.dataDir, config.musicRoots, {
        info: (message) => app.log.info(message),
        warn: (message) => app.log.warn(message),
      });
    } catch (error) {
      if (error instanceof ScanInProgressError) {
        throw new HttpError(409, "scan_in_progress", error.message);
      }
      throw error;
    }
    scan.then(
      (stats) => app.log.info({ stats }, "Scan completed"),
      (error) => app.log.error(error, "Scan failed"),
    );
    return reply.code(202).send({ status: "started" });
  });

  app.get("/api/scan", async () => getScanStatus(db, config.dataDir));
}
