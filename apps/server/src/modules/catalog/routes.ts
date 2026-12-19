import { createHash } from "node:crypto";
import { promisify } from "node:util";
import { gzip } from "node:zlib";
import type { FastifyInstance } from "fastify";
import type { Config } from "../../config.js";
import type { Db } from "../../db/connection.js";
import { createCatalogQueries } from "./queries.js";

const compress = promisify(gzip);

interface Built {
  changes: string;
  etag: string;
  body: string;
  gzipped: Promise<Buffer>;
}

export function registerCatalogRoutes(app: FastifyInstance, db: Db, config: Config) {
  const getCatalog = createCatalogQueries(db, config);
  const ownChanges = db.prepare<[], number>("SELECT total_changes()").pluck();
  let last: Built | undefined;

  /** The catalog, built again only if something was written to the database since. */
  function build(): Built {
    // Writes through this connection, and through others (a scan from the CLI).
    const changes = `${ownChanges.get()}-${db.pragma("data_version", { simple: true })}`;
    if (last?.changes === changes) return last;
    const body = JSON.stringify(getCatalog());
    const etag = `"${createHash("sha1").update(body).digest("hex")}"`;
    // Most writes do not change the catalog, e.g. a scan that finds nothing new.
    if (last?.etag === etag) last = { ...last, changes };
    else last = { changes, etag, body, gzipped: compress(body) };
    return last;
  }

  app.get("/api/catalog", async (request, reply) => {
    const { etag, body, gzipped } = build();
    reply
      .header("ETag", etag)
      .header("Cache-Control", "no-cache")
      .header("Vary", "Accept-Encoding");
    if (request.headers["if-none-match"]?.includes(etag)) return reply.code(304).send();
    reply.type("application/json; charset=utf-8");
    if (!request.headers["accept-encoding"]?.includes("gzip")) return reply.send(body);
    return reply.header("Content-Encoding", "gzip").send(await gzipped);
  });
}
