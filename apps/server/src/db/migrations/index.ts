import type { Migration } from "../migrate.js";
import library from "./001_library.js";

// Append new migrations at the end; never edit one that has already shipped.
export const migrations: Migration[] = [library];
