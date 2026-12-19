import { Link } from "react-router";
import { useAlbums } from "../api/queries";
import { plural } from "../lib/format";
import { AlbumMenu } from "./AlbumActions";
import { Cover } from "./Cover";

/** The albums on trial, newest first, in a row above the catalog. Nothing if there are none. */
export function TrialAlbums() {
  const albums = useAlbums({ sort: "recent", section: "trial" });
  if (albums.items.length === 0) return null;
  return (
    <section className="mb-8 rounded-xl border border-line bg-surface p-4">
      <h2 className="mb-3 flex items-baseline gap-2 text-lg font-semibold">
        En prueba
        <span className="text-sm font-normal text-muted">
          {plural(albums.total ?? albums.items.length, "disco", "discos")}
        </span>
      </h2>
      <ul className="flex gap-4 overflow-x-auto pb-2">
        {albums.items.map((album) => (
          <li key={album.id} className="w-36 shrink-0">
            <Link to={`/albums/${album.id}`} className="group block">
              <Cover
                coverId={album.coverId}
                className="aspect-square w-full rounded-md shadow-sm transition group-hover:brightness-90"
              />
              <p className="mt-2 truncate text-sm font-medium group-hover:underline">
                {album.title}
              </p>
            </Link>
            <div className="flex items-center justify-between gap-1">
              <Link
                to={`/artists/${album.artist.id}`}
                className="truncate text-sm text-muted hover:underline"
              >
                {album.artist.name}
              </Link>
              <AlbumMenu
                album={album}
                className="shrink-0 rounded-full p-1 text-muted hover:bg-surface-2 hover:text-text"
              />
            </div>
          </li>
        ))}
        {albums.hasNextPage && (
          <li className="shrink-0 self-center">
            <button
              type="button"
              onClick={() => albums.fetchNextPage()}
              disabled={albums.isFetchingNextPage}
              className="rounded-full border border-line px-4 py-2 text-sm hover:bg-surface-2 disabled:opacity-50"
            >
              Ver más
            </button>
          </li>
        )}
      </ul>
    </section>
  );
}
