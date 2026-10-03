import type { TrackSummary } from "@melomano/api-types";
import { type ReactNode, useState } from "react";
import { useNavigate } from "react-router";
import { usePlayer } from "../player/PlayerContext";
import { NewPlaylistDialog, PlaylistPickerItems, useAddTo } from "./AddToPlaylist";
import { MoreIcon, PlaylistIcon, PlayNextIcon, PlusIcon } from "./icons";
import { Menu, MenuItem, MenuSeparator } from "./Menu";

/**
 * The "⋯" menu of a track: queue actions, add to a playlist (a second view of the same
 * menu), go to its album or artist, and `extra` items from the list (e.g. remove).
 */
export function TrackMenu({
  track,
  extra,
  excludePlaylist,
  className = "",
}: {
  track: TrackSummary;
  extra?: ReactNode;
  excludePlaylist?: number;
  className?: string;
}) {
  const [creating, setCreating] = useState(false);
  return (
    <>
      <Menu
        label={`Más acciones para ${track.title}`}
        trigger={<MoreIcon width={18} height={18} />}
        className={`rounded p-1 text-muted hover:bg-surface-2 hover:text-text ${className}`}
      >
        <TrackMenuItems
          track={track}
          extra={extra}
          excludePlaylist={excludePlaylist}
          onCreatePlaylist={() => setCreating(true)}
        />
      </Menu>
      {creating && (
        <NewPlaylistDialog target={{ trackIds: [track.id] }} onClose={() => setCreating(false)} />
      )}
    </>
  );
}

// Mounted only while the menu is open, so it always opens on the main view (and rows that
// are not open do not set up any of this).
function TrackMenuItems({
  track,
  extra,
  excludePlaylist,
  onCreatePlaylist,
}: {
  track: TrackSummary;
  extra?: ReactNode;
  excludePlaylist?: number;
  onCreatePlaylist: () => void;
}) {
  const player = usePlayer();
  const navigate = useNavigate();
  const addTo = useAddTo({ trackIds: [track.id] });
  const [picking, setPicking] = useState(false);

  if (picking) {
    return (
      <PlaylistPickerItems onPick={addTo} onCreate={onCreatePlaylist} exclude={excludePlaylist} />
    );
  }
  return (
    <>
      <MenuItem onSelect={() => player.playNext([track])}>
        <PlayNextIcon width={18} height={18} /> Reproducir a continuación
      </MenuItem>
      <MenuItem onSelect={() => player.enqueue([track])}>
        <PlusIcon width={18} height={18} /> Agregar a la cola
      </MenuItem>
      <MenuItem keepOpen onSelect={() => setPicking(true)}>
        <PlaylistIcon width={18} height={18} /> Agregar a playlist…
      </MenuItem>
      <MenuSeparator />
      <MenuItem onSelect={() => navigate(`/albums/${track.album.id}`)}>Ir al álbum</MenuItem>
      <MenuItem onSelect={() => navigate(`/artists/${track.artist.id}`)}>Ir al artista</MenuItem>
      {extra && (
        <>
          <MenuSeparator />
          {extra}
        </>
      )}
    </>
  );
}
