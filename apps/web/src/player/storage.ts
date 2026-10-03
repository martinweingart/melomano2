import type { TrackSummary } from "@melomano/api-types";
import { EMPTY, type QueueState, type RepeatMode, toEntries } from "./queue";

// The queue is per browser (decision 0008): it lives in localStorage. The position goes in
// its own small key because it is saved often, while the queue can be large.
const QUEUE_KEY = "melomano.queue.v1";
const POSITION_KEY = "melomano.position.v1";

interface SavedQueue {
  tracks: TrackSummary[];
  index: number;
  repeat: RepeatMode;
}

const REPEAT_MODES: RepeatMode[] = ["off", "all", "one"];

/** The saved queue, paused, or an empty one. Storage can be missing or blocked. */
export function loadQueue(): QueueState {
  try {
    const saved = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "null") as SavedQueue | null;
    if (!saved || !Array.isArray(saved.tracks)) return EMPTY;
    const repeat = REPEAT_MODES.includes(saved.repeat) ? saved.repeat : "off";
    const index =
      saved.tracks.length === 0 ? -1 : Math.min(Math.max(saved.index, 0), saved.tracks.length - 1);
    return { ...EMPTY, queue: toEntries(saved.tracks), index, repeat };
  } catch {
    return EMPTY;
  }
}

export function saveQueue({
  queue,
  index,
  repeat,
}: Pick<QueueState, "queue" | "index" | "repeat">) {
  const saved: SavedQueue = { tracks: queue.map((entry) => entry.track), index, repeat };
  try {
    localStorage.setItem(QUEUE_KEY, JSON.stringify(saved));
  } catch {
    // Full or blocked: the queue just won't survive a reload.
  }
}

export function loadPosition(): number {
  try {
    const position = Number(localStorage.getItem(POSITION_KEY));
    return Number.isFinite(position) && position > 0 ? position : 0;
  } catch {
    return 0;
  }
}

export function savePosition(seconds: number) {
  try {
    localStorage.setItem(POSITION_KEY, String(Math.floor(seconds)));
  } catch {
    // Same as above.
  }
}
