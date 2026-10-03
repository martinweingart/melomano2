import type { PlaylistSummary } from "@melomano/api-types";
import { Link } from "react-router";
import { plural } from "../lib/format";
import { Cover } from "./Cover";

export function PlaylistGrid({ playlists }: { playlists: PlaylistSummary[] }) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-6">
      {playlists.map((playlist) => (
        <li key={playlist.id} className="min-w-0">
          <Link to={`/playlists/${playlist.id}`} className="group block">
            <Cover
              coverId={playlist.coverId}
              className="aspect-square w-full rounded-md shadow-sm transition group-hover:brightness-90"
            />
            <p className="mt-2 truncate font-medium group-hover:underline">{playlist.name}</p>
          </Link>
          <p className="truncate text-sm text-muted">
            {plural(playlist.trackCount, "canción", "canciones")}
          </p>
        </li>
      ))}
    </ul>
  );
}
