import type { Paging } from "../modules/library/queries.js";

export const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "integer", minimum: 1 } },
} as const;

export interface IdParams {
  id: number;
}

/** Querystring for paginated lists; the first sort is the default. */
export function listQuery(sorts: readonly string[], filters: readonly string[] = []) {
  return {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 500, default: 50 },
      offset: { type: "integer", minimum: 0, default: 0 },
      sort: { type: "string", enum: sorts, default: sorts[0] },
      ...Object.fromEntries(filters.map((name) => [name, { type: "integer", minimum: 1 }])),
    },
  };
}

export type ListQuery<Sort, Filters extends string = never> = Paging & {
  sort: Sort;
} & Partial<Record<Filters, number>>;
