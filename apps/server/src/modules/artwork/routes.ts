import { readFile } from "node:fs/promises";
import type { FastifyInstance } from "fastify";
import type { Config } from "../../config.js";
import { HttpError } from "../../http/errors.js";
import { COVER_ID_PATTERN, createArtworkStore, imageType } from "./store.js";

const coverParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "string", pattern: COVER_ID_PATTERN } },
} as const;

export function registerArtworkRoutes(app: FastifyInstance, config: Config) {
  const artwork = createArtworkStore(config.dataDir);

  // The id is the hash of the image, so its content never changes: cache it forever.
  app.get<{ Params: { id: string } }>(
    "/api/artwork/:id",
    { schema: { params: coverParams } },
    async (request, reply) => {
      const { id } = request.params;
      reply
        .header("ETag", `"${id}"`)
        .header("Cache-Control", "public, max-age=31536000, immutable");
      if (request.headers["if-none-match"]?.includes(`"${id}"`)) {
        return reply.code(304).send();
      }
      let data: Buffer;
      try {
        data = await readFile(artwork.path(id));
      } catch {
        throw new HttpError(404, "not_found", `Artwork ${id} not found`);
      }
      return reply.type(imageType(data) ?? "application/octet-stream").send(data);
    },
  );
}
