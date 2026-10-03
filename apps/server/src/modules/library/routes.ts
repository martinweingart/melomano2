import type { FastifyInstance } from "fastify";
import type { AlbumSort, ArtistSort, TrackSort } from "../../api-types.js";
import type { Db } from "../../db/connection.js";
import { notFound } from "../../http/errors.js";
import { type IdParams, idParams, type ListQuery, listQuery } from "../../http/schemas.js";
import { ALBUM_SORTS, ARTIST_SORTS, createLibraryQueries, TRACK_SORTS } from "./queries.js";

export function registerLibraryRoutes(app: FastifyInstance, db: Db) {
  const library = createLibraryQueries(db);

  app.get<{ Querystring: ListQuery<ArtistSort, "genreId"> }>(
    "/api/artists",
    { schema: { querystring: listQuery(ARTIST_SORTS, ["genreId"]) } },
    async (request) => library.listArtists(request.query),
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
    async (request) => library.listAlbums(request.query),
  );

  app.get<{ Params: IdParams }>(
    "/api/albums/:id",
    { schema: { params: idParams } },
    async (request) => library.getAlbum(request.params.id) ?? notFound("Album", request.params.id),
  );

  app.get<{ Querystring: ListQuery<TrackSort, "artistId" | "albumId" | "genreId"> }>(
    "/api/tracks",
    { schema: { querystring: listQuery(TRACK_SORTS, ["artistId", "albumId", "genreId"]) } },
    async (request) => library.listTracks(request.query),
  );

  app.get<{ Params: IdParams }>(
    "/api/tracks/:id",
    { schema: { params: idParams } },
    async (request) => library.getTrack(request.params.id) ?? notFound("Track", request.params.id),
  );

  app.get("/api/genres", async () => ({ items: library.listGenres() }));

  app.get<{ Params: IdParams }>(
    "/api/genres/:id",
    { schema: { params: idParams } },
    async (request) => library.getGenre(request.params.id) ?? notFound("Genre", request.params.id),
  );
}
