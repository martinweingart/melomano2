import type { FastifyInstance } from "fastify";
import type { Db } from "../../db/connection.js";
import { parseSections, type SectionQuery, sectionParam } from "../../http/schemas.js";
import { createSearchQueries } from "./queries.js";

const searchQuery = {
  type: "object",
  required: ["q"],
  properties: {
    q: { type: "string", maxLength: 200 },
    limit: { type: "integer", minimum: 1, maximum: 50, default: 10 },
    section: sectionParam,
  },
} as const;

export function registerSearchRoutes(app: FastifyInstance, db: Db) {
  const queries = createSearchQueries(db);

  app.get<{ Querystring: { q: string; limit: number } & SectionQuery }>(
    "/api/search",
    { schema: { querystring: searchQuery } },
    async (request) =>
      queries.search(request.query.q, request.query.limit, parseSections(request.query)),
  );
}
