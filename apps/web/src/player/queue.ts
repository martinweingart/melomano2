import type { TrackSummary } from "@melomano/api-types";

/** A queue entry. `key` tells apart repeated tracks. */
export interface QueueEntry {
  key: number;
  track: TrackSummary;
}

/** "all" repeats the queue and "one" the current track; "off" stops at the end. */
export type RepeatMode = "off" | "all" | "one";

export interface QueueState {
  queue: QueueEntry[];
  /** Index of the current entry, -1 if there is none. */
  index: number;
  /** Whether the user wants it playing (the audio element follows). */
  playing: boolean;
  repeat: RepeatMode;
  /** Increased to play the current entry again from the start (same entry, so no reload). */
  restart: number;
  /** Track that could not be played, for the player bar. */
  failed?: TrackSummary;
}

export type QueueAction =
  | { type: "play"; tracks: TrackSummary[]; start: number }
  | { type: "playNow"; tracks: TrackSummary[] }
  | { type: "enqueue"; tracks: TrackSummary[] }
  | { type: "playNext"; tracks: TrackSummary[] }
  | { type: "jump"; index: number }
  | { type: "next" }
  | { type: "previous" }
  | { type: "ended" }
  | { type: "failed" }
  | { type: "setPlaying"; playing: boolean }
  | { type: "move"; from: number; to: number }
  | { type: "remove"; index: number }
  | { type: "removeAlbum"; albumId: number }
  | { type: "clear" }
  | { type: "setRepeat"; repeat: RepeatMode };

let nextKey = 1;
export const toEntries = (tracks: TrackSummary[]): QueueEntry[] =>
  tracks.map((track) => ({ key: nextKey++, track }));

export const EMPTY: QueueState = {
  queue: [],
  index: -1,
  playing: false,
  repeat: "off",
  restart: 0,
};

/** Moves to `index` and plays; the same entry again starts over. */
function goTo(state: QueueState, index: number): QueueState {
  return {
    ...state,
    index,
    playing: true,
    failed: undefined,
    restart: index === state.index ? state.restart + 1 : state.restart,
  };
}

/** Inserts the tracks right after the current entry. */
function insertAfterCurrent(state: QueueState, tracks: TrackSummary[]) {
  const at = state.index + 1;
  return [...state.queue.slice(0, at), ...toEntries(tracks), ...state.queue.slice(at)];
}

export function queueReducer(state: QueueState, action: QueueAction): QueueState {
  const { queue, index, repeat } = state;
  const last = queue.length - 1;
  switch (action.type) {
    case "play":
      if (action.tracks.length === 0) return state;
      return {
        ...state,
        queue: toEntries(action.tracks),
        index: action.start,
        playing: true,
        failed: undefined,
      };
    case "playNow":
      // Right after the current entry, so the rest of the queue still plays afterwards.
      if (action.tracks.length === 0) return state;
      return goTo({ ...state, queue: insertAfterCurrent(state, action.tracks) }, index + 1);
    case "enqueue":
      return {
        ...state,
        queue: [...queue, ...toEntries(action.tracks)],
        index: index === -1 && action.tracks.length > 0 ? 0 : index,
      };
    case "playNext":
      return {
        ...state,
        queue: insertAfterCurrent(state, action.tracks),
        index: index === -1 && action.tracks.length > 0 ? 0 : index,
      };
    case "jump":
      return goTo(state, action.index);
    case "next":
      if (index < last) return goTo(state, index + 1);
      return repeat === "all" && queue.length > 0 ? goTo(state, 0) : state;
    case "previous":
      if (index > 0) return goTo(state, index - 1);
      return repeat === "all" && queue.length > 0 ? goTo(state, last) : state;
    case "ended":
      if (repeat === "one") return goTo(state, index);
      if (index < last) return goTo(state, index + 1);
      return repeat === "all" ? goTo(state, 0) : { ...state, playing: false };
    case "failed": {
      // Never wraps around or repeats: a queue where nothing plays must not loop forever.
      const failed = queue[index]?.track;
      return index < last
        ? { ...state, index: index + 1, failed }
        : { ...state, playing: false, failed };
    }
    case "setPlaying":
      return state.playing === action.playing ? state : { ...state, playing: action.playing };
    case "move": {
      const { from, to } = action;
      const entry = queue[from];
      if (!entry || from === to) return state;
      const moved = queue.filter((_, i) => i !== from);
      moved.splice(to, 0, entry);
      // The current entry keeps playing wherever it ends up.
      let newIndex = index;
      if (from === index) newIndex = to;
      else if (from < index && to >= index) newIndex = index - 1;
      else if (from > index && to <= index) newIndex = index + 1;
      return { ...state, queue: moved, index: newIndex };
    }
    case "remove": {
      const rest = queue.filter((_, i) => i !== action.index);
      if (rest.length === 0) return { ...EMPTY, repeat };
      // Removing the current entry moves on to the one that took its place.
      const newIndex = action.index < index ? index - 1 : Math.min(index, rest.length - 1);
      const playing =
        action.index === index && action.index === rest.length ? false : state.playing;
      return { ...state, queue: rest, index: newIndex, playing };
    }
    case "removeAlbum":
      // From the end, so the indexes of the ones left do not change.
      return queue.reduceRight(
        (current, { track }, i) =>
          track.album.id === action.albumId
            ? queueReducer(current, { type: "remove", index: i })
            : current,
        state,
      );
    case "clear":
      return { ...EMPTY, repeat };
    case "setRepeat":
      return { ...state, repeat: action.repeat };
  }
}
