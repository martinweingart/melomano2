import type { FastifyInstance } from "fastify";
import type { Db } from "../../db/connection.js";
import { HttpError, notFound } from "../../http/errors.js";
import { type IdParams, idParams } from "../../http/schemas.js";
import { createPlaylistRepository, type PlaylistInput } from "./repository.js";

const MAX_TRACKS_PER_REQUEST = 5000;

const playlistBody = {
  type: "object",
  required: ["name"],
  additionalProperties: false,
  properties: {
    name: { type: "string", maxLength: 200, pattern: "\\S" },
    description: { type: ["string", "null"], maxLength: 2000 },
  },
} as const;

interface PlaylistBody {
  name: string;
  description?: string | null;
}

const addItemsBody = {
  type: "object",
  additionalProperties: false,
  properties: {
    trackIds: {
      type: "array",
      minItems: 1,
      maxItems: MAX_TRACKS_PER_REQUEST,
      items: { type: "integer", minimum: 1 },
    },
    albumId: { type: "integer", minimum: 1 },
    position: { type: "integer", minimum: 0 },
  },
} as const;

interface AddItemsBody {
  trackIds?: number[];
  albumId?: number;
  position?: number;
}

const itemParams = {
  type: "object",
  required: ["id", "itemId"],
  properties: {
    id: { type: "integer", minimum: 1 },
    itemId: { type: "integer", minimum: 1 },
  },
} as const;

interface ItemParams {
  id: number;
  itemId: number;
}

const moveItemBody = {
  type: "object",
  required: ["position"],
  additionalProperties: false,
  properties: { position: { type: "integer", minimum: 0 } },
} as const;

/** Trims the name and stores a blank description as null. */
function toInput({ name, description }: PlaylistBody): PlaylistInput {
  return { name: name.trim(), description: description?.trim() || null };
}

const itemNotFound = (itemId: number): never => {
  throw new HttpError(404, "not_found", `Playlist item ${itemId} not found`);
};

export function registerPlaylistRoutes(app: FastifyInstance, db: Db) {
  const playlists = createPlaylistRepository(db);

  app.get("/api/playlists", async () => ({ items: playlists.list() }));

  app.post<{ Body: PlaylistBody }>(
    "/api/playlists",
    { schema: { body: playlistBody } },
    async (request, reply) => reply.code(201).send(playlists.create(toInput(request.body))),
  );

  app.get<{ Params: IdParams }>(
    "/api/playlists/:id",
    { schema: { params: idParams } },
    async (request) => playlists.get(request.params.id) ?? notFound("Playlist", request.params.id),
  );

  app.put<{ Params: IdParams; Body: PlaylistBody }>(
    "/api/playlists/:id",
    { schema: { params: idParams, body: playlistBody } },
    async (request) =>
      playlists.update(request.params.id, toInput(request.body)) ??
      notFound("Playlist", request.params.id),
  );

  app.delete<{ Params: IdParams }>(
    "/api/playlists/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      if (!playlists.delete(request.params.id)) notFound("Playlist", request.params.id);
      return reply.code(204).send();
    },
  );

  app.post<{ Params: IdParams; Body: AddItemsBody }>(
    "/api/playlists/:id/items",
    { schema: { params: idParams, body: addItemsBody } },
    async (request) => {
      const { id } = request.params;
      const { trackIds, albumId, position } = request.body;
      if ((trackIds === undefined) === (albumId === undefined)) {
        throw new HttpError(400, "bad_request", "Send either trackIds or albumId");
      }
      let ids: number[];
      if (albumId !== undefined) {
        ids = playlists.albumTrackIds(albumId) ?? notFound("Album", albumId);
      } else {
        ids = trackIds as number[];
        const missing = playlists.missingTrack(ids);
        if (missing !== undefined) notFound("Track", missing);
      }
      return playlists.addTracks(id, ids, position) ?? notFound("Playlist", id);
    },
  );

  app.patch<{ Params: ItemParams; Body: { position: number } }>(
    "/api/playlists/:id/items/:itemId",
    { schema: { params: itemParams, body: moveItemBody } },
    async (request) => {
      const { id, itemId } = request.params;
      const result = playlists.moveItem(id, itemId, request.body.position);
      if (result === null) return itemNotFound(itemId);
      return result ?? notFound("Playlist", id);
    },
  );

  app.delete<{ Params: ItemParams }>(
    "/api/playlists/:id/items/:itemId",
    { schema: { params: itemParams } },
    async (request) => {
      const { id, itemId } = request.params;
      const result = playlists.removeItem(id, itemId);
      if (result === null) return itemNotFound(itemId);
      return result ?? notFound("Playlist", id);
    },
  );
}
