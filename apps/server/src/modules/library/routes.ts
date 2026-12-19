import type { FastifyInstance } from "fastify";
import type { AlbumSort, ArtistSort, SectionSummary, TrackSort } from "../../api-types.js";
import type { Config } from "../../config.js";
import type { Db } from "../../db/connection.js";
import { notFound } from "../../http/errors.js";
import {
  type IdParams,
  idParams,
  type ListQuery,
  listQuery,
  parseSections,
  type SectionQuery,
  sectionParam,
} from "../../http/schemas.js";
import { ALBUM_SORTS, ARTIST_SORTS, createLibraryQueries, TRACK_SORTS } from "./queries.js";
import { type CatalogSection, createAlbumManager } from "./service.js";

const sectionQuery = { type: "object", properties: { section: sectionParam } } as const;

const moveBody = {
  type: "object",
  required: ["section"],
  properties: { section: { type: "string", enum: ["main", "classical"] } },
} as const;

export function registerLibraryRoutes(app: FastifyInstance, db: Db, config: Config) {
  const library = createLibraryQueries(db);
  const manager = createAlbumManager(db, config);

  app.get<{ Querystring: ListQuery<ArtistSort, "genreId"> }>(
    "/api/artists",
    { schema: { querystring: listQuery(ARTIST_SORTS, ["genreId"]) } },
    async (request) =>
      library.listArtists({ ...request.query, sections: parseSections(request.query) }),
  );

  app.get<{ Params: IdParams }>(
    "/api/artists/:id",
    { schema: { params: idParams } },
    async (request) =>
      library.getArtist(request.params.id) ?? notFound("Artist", request.params.id),
  );

  app.get<{ Querystring: ListQuery<AlbumSort, "artistId" | "genreId"> }>(
    "/api/albums",
    { schema: { querystring: listQuery(ALBUM_SORTS, ["artistId", "genreId"]) } },
    async (request) =>
      library.listAlbums({ ...request.query, sections: parseSections(request.query) }),
  );

  app.get<{ Params: IdParams }>(
    "/api/albums/:id",
    { schema: { params: idParams } },
    async (request) => library.getAlbum(request.params.id) ?? notFound("Album", request.params.id),
  );

  app.get<{ Querystring: ListQuery<TrackSort, "artistId" | "albumId" | "genreId"> }>(
    "/api/tracks",
    { schema: { querystring: listQuery(TRACK_SORTS, ["artistId", "albumId", "genreId"]) } },
    async (request) =>
      library.listTracks({ ...request.query, sections: parseSections(request.query) }),
  );

  app.get<{ Params: IdParams }>(
    "/api/tracks/:id",
    { schema: { params: idParams } },
    async (request) => library.getTrack(request.params.id) ?? notFound("Track", request.params.id),
  );

  app.get<{ Querystring: SectionQuery }>(
    "/api/genres",
    { schema: { querystring: sectionQuery } },
    async (request) => ({ items: library.listGenres({ sections: parseSections(request.query) }) }),
  );

  app.get<{ Params: IdParams; Querystring: SectionQuery }>(
    "/api/genres/:id",
    { schema: { params: idParams, querystring: sectionQuery } },
    async (request) =>
      library.getGenre(request.params.id, { sections: parseSections(request.query) }) ??
      notFound("Genre", request.params.id),
  );

  app.get("/api/sections", async () => {
    const counts = new Map(library.albumCounts().map(({ id, albumCount }) => [id, albumCount]));
    const items = (["main", "classical", "trial"] as const).map(
      (id): SectionSummary => ({
        id,
        configured: config.musicRoots.some((root) => root.section === id),
        albumCount: counts.get(id) ?? 0,
      }),
    );
    return { items };
  });

  // Both change the files on the server. The album keeps its id (and its tracks theirs) when
  // it moves; deleted, its files go to the trash for a while (see files.ts).
  app.post<{ Params: IdParams; Body: { section: CatalogSection } }>(
    "/api/albums/:id/move",
    { schema: { params: idParams, body: moveBody } },
    async (request) => {
      const { id } = request.params;
      await manager.move(id, request.body.section);
      return library.getAlbum(id) ?? notFound("Album", id);
    },
  );

  app.delete<{ Params: IdParams }>(
    "/api/albums/:id",
    { schema: { params: idParams } },
    async (request, reply) => {
      await manager.remove(request.params.id);
      return reply.code(204).send();
    },
  );
}
