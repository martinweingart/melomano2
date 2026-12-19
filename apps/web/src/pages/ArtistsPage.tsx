import type { ArtistSort } from "@melomano/api-types";
import { useArtists } from "../api/queries";
import { ArtistList } from "../components/ArtistList";
import { PageHeader, SortSelect } from "../components/PageHeader";
import { ErrorMessage, Loading, LoadMore } from "../components/states";
import { plural } from "../lib/format";
import { useMode } from "../lib/mode";
import { useChoiceParam } from "../lib/params";
import { LibraryEmpty } from "./AlbumsPage";

const SORTS: Record<ArtistSort, string> = { name: "Nombre", recent: "Agregados recientemente" };

export function ArtistsPage() {
  const [sort, setSort] = useChoiceParam("sort", SORTS);
  const { mode } = useMode();
  const artists = useArtists({ sort, section: mode });

  return (
    <>
      <PageHeader
        title="Artistas"
        subtitle={artists.total !== undefined && plural(artists.total, "artista", "artistas")}
        actions={<SortSelect value={sort} options={SORTS} onChange={setSort} />}
      />
      {artists.isPending ? (
        <Loading />
      ) : artists.isError ? (
        <ErrorMessage error={artists.error} />
      ) : artists.items.length === 0 ? (
        <LibraryEmpty />
      ) : (
        <>
          <ArtistList artists={artists.items} />
          <LoadMore {...artists} />
        </>
      )}
    </>
  );
}
