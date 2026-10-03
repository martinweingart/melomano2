import type { ArtistSummary } from "@melomano/api-types";
import { Link } from "react-router";
import { plural } from "../lib/format";

export function ArtistList({ artists }: { artists: ArtistSummary[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(16rem,1fr))] gap-2">
      {artists.map((artist) => (
        <li key={artist.id}>
          <Link
            to={`/artists/${artist.id}`}
            className="flex items-center gap-3 rounded-md p-2 hover:bg-surface"
          >
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-surface-2 text-lg font-semibold text-muted">
              {artist.name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0">
              <span className="block truncate font-medium">{artist.name}</span>
              <span className="block text-sm text-muted">
                {plural(artist.albumCount, "álbum", "álbumes")} ·{" "}
                {plural(artist.trackCount, "canción", "canciones")}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
