import { existsSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import fastifyStatic from "@fastify/static";
import type { FastifyInstance } from "fastify";

/** Where `npm run build` leaves the web client (src/http and dist/http are at the same depth). */
export const DEFAULT_WEB_DIR = resolve(import.meta.dirname, "../../../web/dist");

/**
 * Serves the built web client from the same port as the API. Returns false (and serves
 * nothing) if it has not been built, e.g. in development, where Vite serves it.
 */
export function registerWebApp(app: FastifyInstance, webDir: string): boolean {
  if (!existsSync(join(webDir, "index.html"))) return false;
  const assets = join(webDir, "assets") + sep;
  app.register(fastifyStatic, {
    root: webDir,
    cacheControl: false,
    // Vite puts a content hash in every asset name; index.html must always be revalidated.
    setHeaders: (reply, path) => {
      reply.header(
        "Cache-Control",
        path.startsWith(assets) ? "public, max-age=31536000, immutable" : "no-cache",
      );
    },
  });
  return true;
}
