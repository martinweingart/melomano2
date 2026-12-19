import type { Migration } from "../migrate.js";
import library from "./001_library.js";
import sortKeys from "./002_sort_keys.js";
import search from "./003_search.js";
import artwork from "./004_artwork.js";
import playlists from "./005_playlists.js";
import playlistSearch from "./006_playlist_search.js";
import libraryId from "./007_library_id.js";
import sections from "./008_sections.js";

// Append new migrations at the end; never edit one that has already shipped.
export const migrations: Migration[] = [
  library,
  sortKeys,
  search,
  artwork,
  playlists,
  playlistSearch,
  libraryId,
  sections,
];
