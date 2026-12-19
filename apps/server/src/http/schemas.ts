import type { Paging, Section } from "../api-types.js";

export const idParams = {
  type: "object",
  required: ["id"],
  properties: { id: { type: "integer", minimum: 1 } },
} as const;

export interface IdParams {
  id: number;
}

const SECTIONS = ["main", "classical", "trial"] as const satisfies readonly Section[];

/** One or more sections of the library separated by commas; omitted, all of them. */
export const sectionParam = {
  type: "string",
  pattern: `^(${SECTIONS.join("|")})(,(${SECTIONS.join("|")}))*$`,
} as const;

export interface SectionQuery {
  section?: string;
}

/** The sections of a validated `section` parameter, or undefined for all of them. */
export function parseSections({ section }: SectionQuery): Section[] | undefined {
  const names = section?.split(",");
  return names && SECTIONS.filter((name) => names.includes(name));
}

/** Querystring for paginated lists; the first sort is the default. */
export function listQuery(sorts: readonly string[], filters: readonly string[] = []) {
  return {
    type: "object",
    properties: {
      limit: { type: "integer", minimum: 1, maximum: 500, default: 50 },
      offset: { type: "integer", minimum: 0, default: 0 },
      sort: { type: "string", enum: sorts, default: sorts[0] },
      section: sectionParam,
      ...Object.fromEntries(filters.map((name) => [name, { type: "integer", minimum: 1 }])),
    },
  };
}

export type ListQuery<Sort, Filters extends string = never> = Paging & {
  sort: Sort;
} & SectionQuery &
  Partial<Record<Filters, number>>;
