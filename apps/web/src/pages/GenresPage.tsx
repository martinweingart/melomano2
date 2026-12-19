import { Link } from "react-router";
import { useGenres } from "../api/queries";
import { PageHeader } from "../components/PageHeader";
import { ErrorMessage, Loading } from "../components/states";
import { plural } from "../lib/format";
import { useMode } from "../lib/mode";
import { LibraryEmpty } from "./AlbumsPage";

export function GenresPage() {
  const { mode } = useMode();
  const genres = useGenres(mode);
  return (
    <>
      <PageHeader
        title="Géneros"
        subtitle={genres.data && plural(genres.data.length, "género", "géneros")}
      />
      {genres.isPending ? (
        <Loading />
      ) : genres.isError ? (
        <ErrorMessage error={genres.error} />
      ) : genres.data.length === 0 ? (
        <LibraryEmpty />
      ) : (
        <GenreChips genres={genres.data} />
      )}
    </>
  );
}

export function GenreChips({
  genres,
}: {
  genres: { id: number; name: string; trackCount: number }[];
}) {
  return (
    <ul className="flex flex-wrap gap-2">
      {genres.map((genre) => (
        <li key={genre.id}>
          <Link
            to={`/genres/${genre.id}`}
            className="flex items-baseline gap-2 rounded-full border border-line px-4 py-2 hover:bg-surface"
          >
            <span className="font-medium">{genre.name}</span>
            <span className="text-xs text-muted tabular-nums">{genre.trackCount}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
