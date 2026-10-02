import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname } from "node:path";
import type { FastifyInstance } from "fastify";
import type { Db } from "../../db/connection.js";
import { HttpError, notFound } from "../../http/errors.js";
import { type IdParams, idParams } from "../../http/schemas.js";
import { createLibraryQueries } from "../library/queries.js";

// By extension: the scanner only indexes these (see walk.ts).
const CONTENT_TYPES: Record<string, string> = {
  ".mp3": "audio/mpeg",
  ".flac": "audio/flac",
  ".m4a": "audio/mp4",
  ".mp4": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".opus": "audio/ogg",
  ".wav": "audio/wav",
};

interface ByteRange {
  start: number;
  end: number;
}

/**
 * Parses a single-range `Range: bytes=...` header (`a-b`, `a-` or `-suffix`).
 * Returns undefined when the whole file should be sent (no header, a different unit,
 * several ranges or bad syntax: all allowed by RFC 9110) and null when unsatisfiable.
 */
export function parseRange(header: string | undefined, size: number): ByteRange | null | undefined {
  const match = header?.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return undefined;
  const [, first = "", last = ""] = match;
  if (first === "" && last === "") return undefined;
  if (first === "") {
    const suffix = Number(last);
    return suffix === 0 || size === 0 ? null : { start: Math.max(size - suffix, 0), end: size - 1 };
  }
  const start = Number(first);
  const end = last === "" ? size - 1 : Math.min(Number(last), size - 1);
  if (last !== "" && Number(last) < start) return undefined;
  return start >= size ? null : { start, end };
}

export function registerStreamRoutes(app: FastifyInstance, db: Db) {
  const library = createLibraryQueries(db);

  app.get<{ Params: IdParams }>(
    "/api/stream/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      const { id } = request.params;
      const path = library.trackPath(id) ?? notFound("Track", id);
      let size: number;
      try {
        size = (await stat(path)).size;
      } catch {
        // Deleted or moved since the last scan, or its disk is unmounted.
        throw new HttpError(404, "file_unavailable", `The file of track ${id} is not available`);
      }

      const range = parseRange(request.headers.range, size);
      reply.header("Accept-Ranges", "bytes");
      if (range === null) {
        reply.header("Content-Range", `bytes */${size}`);
        throw new HttpError(416, "range_not_satisfiable", `Range not satisfiable (size ${size})`);
      }
      const { start, end } = range ?? { start: 0, end: size - 1 };
      if (range) reply.code(206).header("Content-Range", `bytes ${start}-${end}/${size}`);
      return reply
        .type(CONTENT_TYPES[extname(path).toLowerCase()] ?? "application/octet-stream")
        .header("Content-Length", end - start + 1)
        .send(size === 0 ? "" : createReadStream(path, { start, end }));
    },
  );
}
