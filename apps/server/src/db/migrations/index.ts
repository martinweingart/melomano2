import type { Migration } from "../migrate.js";
import library from "./001_library.js";
import sortKeys from "./002_sort_keys.js";
import search from "./003_search.js";

// Append new migrations at the end; never edit one that has already shipped.
export const migrations: Migration[] = [library, sortKeys, search];
