import type { AlbumSummary } from "@melomano/api-types";
import { Link } from "react-router";
import { Cover } from "./Cover";

export function AlbumGrid({
  albums,
  showArtist = true,
}: {
  albums: AlbumSummary[];
  showArtist?: boolean;
}) {
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-4 gap-y-6">
      {albums.map((album) => (
        <li key={album.id} className="min-w-0">
          <Link to={`/albums/${album.id}`} className="group block">
            <Cover
              coverId={album.coverId}
              className="aspect-square w-full rounded-md shadow-sm transition group-hover:brightness-90"
            />
            <p className="mt-2 truncate font-medium group-hover:underline">{album.title}</p>
          </Link>
          <p className="truncate text-sm text-muted">
            {album.section === "trial" && (
              <span className="mr-1 rounded bg-accent px-1 py-0.5 text-xs text-accent-text">
                En prueba
              </span>
            )}
            {showArtist && (
              <Link to={`/artists/${album.artist.id}`} className="hover:underline">
                {album.artist.name}
              </Link>
            )}
            {showArtist && album.year ? " · " : ""}
            {album.year}
          </p>
        </li>
      ))}
    </ul>
  );
}
