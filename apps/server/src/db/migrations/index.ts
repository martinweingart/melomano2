import type { Migration } from "../migrate.js";

// Append new migrations at the end; never edit one that has already shipped.
export const migrations: Migration[] = [];
