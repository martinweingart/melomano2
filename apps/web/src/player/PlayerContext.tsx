import type { TrackSummary } from "@melomano/api-types";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  useState,
} from "react";
import { streamUrl } from "../api/client";

/** A queue entry. `key` tells apart repeated tracks. */
export interface QueueEntry {
  key: number;
  track: TrackSummary;
}

interface State {
  queue: QueueEntry[];
  /** Index of the current entry, -1 if there is none. */
  index: number;
  /** Whether the user wants it playing (the audio element follows). */
  playing: boolean;
  /** Track that could not be played, for the player bar. */
  failed?: TrackSummary;
}

type Action =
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
  | { type: "remove"; index: number }
  | { type: "clear" };

let nextKey = 1;
const toEntries = (tracks: TrackSummary[]) => tracks.map((track) => ({ key: nextKey++, track }));

const EMPTY: State = { queue: [], index: -1, playing: false };

function reducer(state: State, action: Action): State {
  const { queue, index } = state;
  switch (action.type) {
    case "play":
      if (action.tracks.length === 0) return state;
      return { queue: toEntries(action.tracks), index: action.start, playing: true };
    case "playNow": {
      // Right after the current entry, so the rest of the queue still plays afterwards.
      if (action.tracks.length === 0) return state;
      const at = index + 1;
      return {
        queue: [...queue.slice(0, at), ...toEntries(action.tracks), ...queue.slice(at)],
        index: at,
        playing: true,
      };
    }
    case "enqueue":
      return {
        ...state,
        queue: [...queue, ...toEntries(action.tracks)],
        index: index === -1 && action.tracks.length > 0 ? 0 : index,
      };
    case "playNext": {
      const at = index + 1;
      return {
        ...state,
        queue: [...queue.slice(0, at), ...toEntries(action.tracks), ...queue.slice(at)],
        index: index === -1 && action.tracks.length > 0 ? 0 : index,
      };
    }
    case "jump":
      return { ...state, index: action.index, playing: true, failed: undefined };
    case "next":
      return index < queue.length - 1 ? { ...state, index: index + 1, failed: undefined } : state;
    case "previous":
      return index > 0 ? { ...state, index: index - 1, failed: undefined } : state;
    case "ended":
      // At the end of the queue, stop on the last track.
      return index < queue.length - 1
        ? { ...state, index: index + 1, playing: true }
        : { ...state, playing: false };
    case "failed": {
      const failed = queue[index]?.track;
      return index < queue.length - 1
        ? { ...state, index: index + 1, failed }
        : { ...state, playing: false, failed };
    }
    case "setPlaying":
      return state.playing === action.playing ? state : { ...state, playing: action.playing };
    case "remove": {
      const rest = queue.filter((_, i) => i !== action.index);
      if (rest.length === 0) return EMPTY;
      // Removing the current entry moves on to the one that took its place.
      const newIndex = action.index < index ? index - 1 : Math.min(index, rest.length - 1);
      const playing =
        action.index === index && action.index === rest.length ? false : state.playing;
      return { ...state, queue: rest, index: newIndex, playing };
    }
    case "clear":
      return EMPTY;
  }
}

export interface Player {
  audio: HTMLAudioElement;
  queue: QueueEntry[];
  index: number;
  current: QueueEntry | undefined;
  playing: boolean;
  failed: TrackSummary | undefined;
  /** Replaces the queue with `tracks` and plays `tracks[start]`. */
  play(tracks: TrackSummary[], start?: number): void;
  /** Inserts the tracks after the current one and plays the first, keeping the rest of the queue. */
  playNow(tracks: TrackSummary[]): void;
  /** Adds the tracks at the end of the queue. */
  enqueue(tracks: TrackSummary[]): void;
  /** Adds the tracks right after the current one. */
  playNext(tracks: TrackSummary[]): void;
  jump(index: number): void;
  toggle(): void;
  next(): void;
  /** Restarts the track if it has played for a few seconds, otherwise goes back one. */
  previous(): void;
  seek(seconds: number): void;
  remove(index: number): void;
  clear(): void;
}

const PlayerContext = createContext<Player | null>(null);

export function PlayerProvider({ children }: { children: ReactNode }) {
  const [audio] = useState(() => new Audio());
  const [state, dispatch] = useReducer(reducer, EMPTY);
  const current = state.queue[state.index];
  const currentKey = current?.key;
  const currentId = current?.track.id;

  // Load the current track when it changes (a repeated track has another key).
  // biome-ignore lint/correctness/useExhaustiveDependencies: reload when the entry changes, even if the track is the same
  useEffect(() => {
    if (currentId === undefined) {
      audio.removeAttribute("src");
      audio.load();
    } else {
      audio.src = streamUrl(currentId);
    }
  }, [audio, currentKey, currentId]);

  // Play or pause; runs after the effect above when the track changes.
  useEffect(() => {
    if (currentKey === undefined) return;
    if (state.playing) {
      audio.play().catch((error: unknown) => {
        // AbortError: a newer track replaced this one before it started. Anything else
        // (e.g. the browser blocked autoplay) leaves the player paused.
        if (!(error instanceof DOMException && error.name === "AbortError")) {
          dispatch({ type: "setPlaying", playing: false });
        }
      });
    } else {
      audio.pause();
    }
  }, [audio, state.playing, currentKey]);

  // Follow the element when something else plays or pauses it (e.g. media keys).
  useEffect(() => {
    const onPlay = () => dispatch({ type: "setPlaying", playing: true });
    const onPause = () => dispatch({ type: "setPlaying", playing: false });
    // "pause" also fires right before "ended", which then moves on and resumes playing.
    const onEnded = () => dispatch({ type: "ended" });
    const onError = () => {
      if (audio.getAttribute("src")) dispatch({ type: "failed" });
    };
    audio.addEventListener("play", onPlay);
    audio.addEventListener("pause", onPause);
    audio.addEventListener("ended", onEnded);
    audio.addEventListener("error", onError);
    return () => {
      audio.removeEventListener("play", onPlay);
      audio.removeEventListener("pause", onPause);
      audio.removeEventListener("ended", onEnded);
      audio.removeEventListener("error", onError);
    };
  }, [audio]);

  const player = useMemo<Player>(
    () => ({
      audio,
      queue: state.queue,
      index: state.index,
      current,
      playing: state.playing,
      failed: state.failed,
      play: (tracks, start = 0) => dispatch({ type: "play", tracks, start }),
      playNow: (tracks) => dispatch({ type: "playNow", tracks }),
      enqueue: (tracks) => dispatch({ type: "enqueue", tracks }),
      playNext: (tracks) => dispatch({ type: "playNext", tracks }),
      jump: (index) => {
        if (index === state.index) audio.currentTime = 0;
        dispatch({ type: "jump", index });
      },
      toggle: () => dispatch({ type: "setPlaying", playing: !state.playing }),
      next: () => dispatch({ type: "next" }),
      previous: () => {
        if (audio.currentTime > 3 || state.index <= 0) audio.currentTime = 0;
        else dispatch({ type: "previous" });
      },
      seek: (seconds) => {
        audio.currentTime = seconds;
      },
      remove: (index) => dispatch({ type: "remove", index }),
      clear: () => dispatch({ type: "clear" }),
    }),
    [audio, state, current],
  );

  return <PlayerContext value={player}>{children}</PlayerContext>;
}

export function usePlayer(): Player {
  const player = useContext(PlayerContext);
  if (!player) throw new Error("usePlayer must be used inside PlayerProvider");
  return player;
}

/**
 * Current position and duration of the audio element, in seconds. Besides listening to its
 * events, it reads the element a few times per second, so the position never stays stale
 * even if a browser skips an event (e.g. around a seek).
 */
export function useAudioTime(audio: HTMLAudioElement) {
  const [time, setTime] = useState({ current: audio.currentTime, duration: audio.duration });
  useEffect(() => {
    const update = () =>
      setTime((previous) =>
        previous.current === audio.currentTime && Object.is(previous.duration, audio.duration)
          ? previous
          : { current: audio.currentTime, duration: audio.duration },
      );
    const events = [
      "timeupdate",
      "durationchange",
      "seeking",
      "seeked",
      "emptied",
      "loadedmetadata",
    ];
    for (const event of events) audio.addEventListener(event, update);
    const timer = setInterval(update, 250);
    update();
    return () => {
      for (const event of events) audio.removeEventListener(event, update);
      clearInterval(timer);
    };
  }, [audio]);
  return time;
}
