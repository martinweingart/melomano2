import type { TrackSort } from "@melomano/api-types";
import { useTracks } from "../api/queries";
import { PageHeader, SortSelect } from "../components/PageHeader";
import { ErrorMessage, Loading, LoadMore } from "../components/states";
import { TrackList } from "../components/TrackList";
import { plural } from "../lib/format";
import { useMode } from "../lib/mode";
import { useChoiceParam } from "../lib/params";
import { LibraryEmpty } from "./AlbumsPage";

const SORTS: Record<TrackSort, string> = {
  artist: "Artista",
  title: "Título",
  album: "Álbum",
  recent: "Agregadas recientemente",
};

export function TracksPage() {
  const [sort, setSort] = useChoiceParam("sort", SORTS);
  const { mode } = useMode();
  const tracks = useTracks({ sort, section: mode });

  return (
    <>
      <PageHeader
        title="Canciones"
        subtitle={tracks.total !== undefined && plural(tracks.total, "canción", "canciones")}
        actions={<SortSelect value={sort} options={SORTS} onChange={setSort} />}
      />
      {tracks.isPending ? (
        <Loading />
      ) : tracks.isError ? (
        <ErrorMessage error={tracks.error} />
      ) : tracks.items.length === 0 ? (
        <LibraryEmpty />
      ) : (
        <>
          {/* Playing a track queues the loaded ones, starting from it. */}
          <TrackList tracks={tracks.items} />
          <LoadMore {...tracks} />
        </>
      )}
    </>
  );
}
