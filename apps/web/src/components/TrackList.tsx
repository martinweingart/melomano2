import type { TrackSummary } from "@melomano/api-types";
import { Fragment, type Key, type ReactNode } from "react";
import { Link } from "react-router";
import { formatDuration } from "../lib/format";
import { useReorder } from "../lib/useReorder";
import { usePlayer } from "../player/PlayerContext";
import { GripIcon, PlayIcon } from "./icons";
import { TrackMenu } from "./TrackMenu";

interface Props {
  tracks: TrackSummary[];
  /** "track": the tag's track number (album view); "index": the position in the list. */
  numbering?: "track" | "index";
  showArtist?: boolean;
  showAlbum?: boolean;
  /** Shows "Disco N" headings when the tracks span several discs. */
  discHeadings?: boolean;
  /** Key of each row (default: track id and position). */
  rowKey?: (index: number) => Key;
  /** Enables drag-to-reorder with a handle on each row. */
  onMove?: (from: number, to: number) => void;
  /** Extra items for a row's menu (e.g. "remove from playlist"). */
  menuExtra?: (index: number) => ReactNode;
  /** The playlist being shown, not offered in "add to playlist". */
  playlistId?: number;
}

// Static class names so Tailwind generates them: [handle] number | title | album? | actions.
const COLUMNS = {
  plain: "grid-cols-[2.5rem_minmax(0,1fr)_auto]",
  album:
    "grid-cols-[2.5rem_minmax(0,1fr)_auto] md:grid-cols-[2.5rem_minmax(0,3fr)_minmax(0,2fr)_auto]",
  handle: "grid-cols-[1.5rem_2.5rem_minmax(0,1fr)_auto]",
  handleAlbum:
    "grid-cols-[1.5rem_2.5rem_minmax(0,1fr)_auto] md:grid-cols-[1.5rem_2.5rem_minmax(0,3fr)_minmax(0,2fr)_auto]",
};

export function TrackList({
  tracks,
  numbering = "index",
  showArtist = true,
  showAlbum = true,
  discHeadings = false,
  rowKey,
  onMove,
  menuExtra,
  playlistId,
}: Props) {
  const player = usePlayer();
  const reorder = useReorder(tracks.length, onMove ?? (() => {}));
  // Clicking a track plays only that track: the rest of the list is not queued.
  const play = (track: TrackSummary) => player.playNow([track]);
  const currentId = player.current?.track.id;
  const multiDisc = discHeadings && new Set(tracks.map((track) => track.discNumber ?? 1)).size > 1;
  const columns =
    COLUMNS[onMove ? (showAlbum ? "handleAlbum" : "handle") : showAlbum ? "album" : "plain"];

  return (
    <ol className={`divide-y divide-line/60 ${reorder.dragging ? "select-none" : ""}`}>
      {tracks.map((track, i) => {
        const disc = track.discNumber ?? 1;
        const newDisc = multiDisc && (i === 0 || (tracks[i - 1]?.discNumber ?? 1) !== disc);
        const isCurrent = track.id === currentId;
        return (
          // A list may repeat a track (e.g. a playlist), so the position is part of the default key.
          <Fragment key={rowKey ? rowKey(i) : `${track.id}-${i}`}>
            {newDisc && (
              <li className="pt-4 pb-1 text-xs font-semibold tracking-wide text-muted uppercase">
                Disco {disc}
              </li>
            )}
            <li
              ref={onMove ? reorder.rowRef(i) : undefined}
              className={`group grid items-center gap-3 rounded px-2 py-1.5 hover:bg-surface ${columns} ${reorder.rowClass(i)}`}
            >
              {onMove && (
                <button
                  type="button"
                  aria-label={`Mover ${track.title} (flechas arriba y abajo)`}
                  title="Arrastrar para mover"
                  {...reorder.handleProps(i)}
                  className="grid h-8 cursor-grab place-items-center text-muted hover:text-text active:cursor-grabbing"
                >
                  <GripIcon width={18} height={18} />
                </button>
              )}
              <button
                type="button"
                onClick={() => play(track)}
                aria-label={`Reproducir ${track.title}`}
                className="grid h-8 place-items-center text-sm text-muted tabular-nums"
              >
                <span className={`group-hover:hidden ${isCurrent ? "text-accent" : ""}`}>
                  {numbering === "track" ? (track.trackNumber ?? "–") : i + 1}
                </span>
                <PlayIcon className="hidden text-text group-hover:block" width={16} height={16} />
              </button>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => play(track)}
                  className={`block max-w-full truncate text-left ${isCurrent ? "text-accent" : ""}`}
                >
                  {track.title}
                </button>
                {showArtist && (
                  <Link
                    to={`/artists/${track.artist.id}`}
                    className="block truncate text-sm text-muted hover:underline"
                  >
                    {track.artist.name}
                  </Link>
                )}
              </div>
              {showAlbum && (
                <Link
                  to={`/albums/${track.album.id}`}
                  className="hidden truncate text-sm text-muted hover:underline md:block"
                >
                  {track.album.title}
                </Link>
              )}
              <div className="flex items-center gap-1">
                <span className="w-12 text-right text-sm text-muted tabular-nums">
                  {formatDuration(track.durationMs)}
                </span>
                {/* Shown on hover with a mouse, always on touch screens (they have no hover). */}
                <TrackMenu
                  track={track}
                  extra={menuExtra?.(i)}
                  excludePlaylist={playlistId}
                  className="opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 aria-expanded:opacity-100 pointer-coarse:opacity-100"
                />
              </div>
            </li>
          </Fragment>
        );
      })}
    </ol>
  );
}
