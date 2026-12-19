import Fastify, { type FastifyError, type FastifyServerOptions } from "fastify";
import type { Config } from "../config.js";
import type { Db } from "../db/connection.js";
import { registerArtworkRoutes } from "../modules/artwork/routes.js";
import { registerCatalogRoutes } from "../modules/catalog/routes.js";
import { registerLibraryRoutes } from "../modules/library/routes.js";
import { registerPlaylistRoutes } from "../modules/playlists/routes.js";
import { registerScanRoutes } from "../modules/scanner/routes.js";
import { registerSearchRoutes } from "../modules/search/routes.js";
import { registerStreamRoutes } from "../modules/stream/routes.js";
import { VERSION } from "../version.js";
import { registerWebApp } from "./web.js";

export interface AppDeps {
  config: Config;
  db: Db;
  logger?: FastifyServerOptions["logger"];
  /** Built web client to serve; omitted, only the API is served. */
  webDir?: string;
}

export function createApp({ config, db, logger = false, webDir }: AppDeps) {
  const app = Fastify({ logger });
  const servesWeb = webDir !== undefined && registerWebApp(app, webDir);

  app.setNotFoundHandler((request, reply) => {
    // The web client routes in the browser (/albums/3…): those pages get index.html.
    // Missing files (a path with an extension) and API routes still get a 404.
    const path = request.url.split("?")[0] ?? "";
    if (
      servesWeb &&
      request.method === "GET" &&
      !path.startsWith("/api/") &&
      !/\.\w+$/.test(path)
    ) {
      return reply.header("Cache-Control", "no-cache").sendFile("index.html");
    }
    reply.code(404).send({
      error: { code: "not_found", message: `Route ${request.method} ${request.url} not found` },
    });
  });

  app.setErrorHandler<FastifyError>((error, request, reply) => {
    const status = error.statusCode ?? 500;
    if (status >= 500) {
      request.log.error(error);
    }
    reply.code(status).send({
      error: {
        code: error.validation ? "bad_request" : (error.code ?? "internal_error"),
        message: status >= 500 ? "Internal server error" : error.message,
      },
    });
  });

  const libraryId = (
    db.prepare("SELECT value FROM meta WHERE key = 'library_id'").get() as { value: string }
  ).value;
  app.get("/api/health", async () => {
    db.prepare("SELECT 1").get();
    return { status: "ok", version: VERSION, libraryId };
  });

  registerLibraryRoutes(app, db, config);
  registerCatalogRoutes(app, db, config);
  registerSearchRoutes(app, db);
  registerStreamRoutes(app, db);
  registerArtworkRoutes(app, config);
  registerPlaylistRoutes(app, db);
  registerScanRoutes(app, db, config);

  if (servesWeb) app.log.info(`Serving the web client from ${webDir}`);
  return app;
}
