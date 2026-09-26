import Fastify, { type FastifyError, type FastifyServerOptions } from "fastify";
import type { Db } from "../db/connection.js";
import { VERSION } from "../version.js";

export interface AppDeps {
  db: Db;
  logger?: FastifyServerOptions["logger"];
}

export function createApp({ db, logger = false }: AppDeps) {
  const app = Fastify({ logger });

  app.setNotFoundHandler((request, reply) => {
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
        code: error.code ?? "internal_error",
        message: status >= 500 ? "Internal server error" : error.message,
      },
    });
  });

  app.get("/api/health", async () => {
    db.prepare("SELECT 1").get();
    return { status: "ok", version: VERSION };
  });

  return app;
}
