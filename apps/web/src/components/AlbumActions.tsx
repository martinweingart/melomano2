import type { AlbumSummary } from "@melomano/api-types";
import { useLocation, useNavigate } from "react-router";
import { albumErrorMessage, useDeleteAlbum, useMoveAlbum } from "../api/albums";
import { type Mode, SECTION_LABELS, useMode } from "../lib/mode";
import { usePlayer } from "../player/PlayerContext";
import { CheckIcon, MoreIcon, TrashIcon } from "./icons";
import { Menu, MenuItem } from "./Menu";
import { Button } from "./PageHeader";
import { useToast } from "./Toast";

/** Moving an album between the folders of the server and deleting it. */
function useAlbumActions(album: AlbumSummary) {
  const { hasClassical } = useMode();
  const move = useMoveAlbum();
  const remove = useDeleteAlbum();
  const player = usePlayer();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const destinations: Mode[] = (
    hasClassical ? (["main", "classical"] as const) : ["main" as const]
  ).filter((section) => section !== album.section);

  // mutateAsync: these buttons can be gone by the time it ends, and the callbacks of
  // mutate() would not run.
  const moveTo = async (section: Mode) => {
    try {
      await move.mutateAsync({ album, section });
      toast(`«${album.title}» ahora está en ${SECTION_LABELS[section]}`);
    } catch (error) {
      toast(`No se pudo mover: ${albumErrorMessage(error as Error)}`, { error: true });
    }
  };

  const deleteAlbum = async () => {
    const question = `¿Borrar «${album.title}» de ${album.artist.name}?\n\nSe borran sus archivos del server y sale de las playlists. Los archivos quedan 30 días en la papelera del server.`;
    if (!confirm(question)) return;
    try {
      await remove.mutateAsync(album);
    } catch (error) {
      toast(`No se pudo borrar: ${albumErrorMessage(error as Error)}`, { error: true });
      return;
    }
    toast(`«${album.title}» borrado`);
    player.removeAlbum(album.id);
    if (location.pathname === `/albums/${album.id}`) navigate("/albums", { replace: true });
  };

  return { destinations, moveTo, deleteAlbum, busy: move.isPending || remove.isPending };
}

const moveLabel = (album: AlbumSummary, section: Mode) =>
  `${album.section === "trial" ? "Conservar en" : "Mover a"} ${SECTION_LABELS[section]}`;

/** The ⋯ menu of an album. */
export function AlbumMenu({ album, className }: { album: AlbumSummary; className?: string }) {
  const actions = useAlbumActions(album);
  return (
    <Menu
      label={`Opciones de «${album.title}»`}
      trigger={<MoreIcon />}
      className={className ?? "rounded-full p-2 text-muted hover:bg-surface-2 hover:text-text"}
    >
      {actions.destinations.map((section) => (
        <MenuItem key={section} onSelect={() => !actions.busy && actions.moveTo(section)}>
          <CheckIcon width={18} height={18} /> {moveLabel(album, section)}
        </MenuItem>
      ))}
      <MenuItem danger onSelect={() => !actions.busy && actions.deleteAlbum()}>
        <TrashIcon width={18} height={18} /> Borrar disco
      </MenuItem>
    </Menu>
  );
}

/** What to do with an album on trial, in its page. */
export function TrialBanner({ album }: { album: AlbumSummary }) {
  const actions = useAlbumActions(album);
  return (
    <section className="mb-8 flex flex-wrap items-center gap-2 rounded-lg border border-line bg-surface px-4 py-3">
      <p className="mr-auto text-sm">
        <strong>En prueba.</strong> ¿Qué hacemos con este disco?
      </p>
      {actions.destinations.map((section) => (
        <Button key={section} onClick={() => actions.moveTo(section)} disabled={actions.busy}>
          <CheckIcon width={16} height={16} /> {moveLabel(album, section)}
        </Button>
      ))}
      <Button onClick={actions.deleteAlbum} disabled={actions.busy}>
        <TrashIcon width={16} height={16} /> Borrar
      </Button>
    </section>
  );
}
