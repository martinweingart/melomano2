import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";

// Space at the bottom of the window covered by the player bar, and the band near each
// edge where dragging scrolls the page.
const PLAYER_BAR = 80;
const EDGE = 64;

interface Drag {
  from: number;
  to: number;
}

/**
 * Drag-to-reorder for a vertical list, with pointer events so it works with a mouse and
 * with a finger. Rows register with `rowRef(index)`; dragging starts from the element that
 * gets `handleProps(index)`. While dragging, `to` is the final position the row would get;
 * on release `onMove(from, to)` is called. Near the top or bottom of the window the page
 * scrolls. The handle also moves the row with the arrow keys.
 */
export function useReorder(count: number, onMove: (from: number, to: number) => void) {
  const rows = useRef(new Map<number, HTMLElement>());
  const [drag, setDrag] = useState<Drag | null>(null);
  const live = useRef<(Drag & { y: number; frame: number }) | null>(null);

  // Final position for a pointer at `y`: how many of the other rows have their middle above it.
  const targetAt = (from: number, y: number) => {
    let to = 0;
    for (const [index, element] of rows.current) {
      if (index === from) continue;
      const rect = element.getBoundingClientRect();
      if (rect.top + rect.height / 2 < y) to++;
    }
    return to;
  };

  const update = () => {
    const current = live.current;
    if (!current) return;
    const to = targetAt(current.from, current.y);
    if (to !== current.to) {
      current.to = to;
      setDrag({ from: current.from, to });
    }
  };

  const autoScroll = () => {
    const current = live.current;
    if (!current) return;
    const bottom = window.innerHeight - PLAYER_BAR;
    const speed =
      current.y < EDGE
        ? -(EDGE - current.y) / 3
        : current.y > bottom - EDGE
          ? (current.y - bottom + EDGE) / 3
          : 0;
    if (speed !== 0) {
      window.scrollBy(0, speed);
      update();
    }
    current.frame = requestAnimationFrame(autoScroll);
  };

  const stop = () => {
    if (live.current) cancelAnimationFrame(live.current.frame);
    live.current = null;
    setDrag(null);
  };

  useEffect(
    () => () => {
      if (live.current) cancelAnimationFrame(live.current.frame);
    },
    [],
  );

  const handleProps = (index: number) => ({
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (event.button !== 0) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      live.current = { from: index, to: index, y: event.clientY, frame: 0 };
      live.current.frame = requestAnimationFrame(autoScroll);
      setDrag({ from: index, to: index });
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      if (!live.current) return;
      live.current.y = event.clientY;
      update();
    },
    onPointerUp: () => {
      const current = live.current;
      stop();
      if (current && current.to !== current.from) onMove(current.from, current.to);
    },
    onPointerCancel: stop,
    onKeyDown: (event: KeyboardEvent<HTMLElement>) => {
      if (event.key === "ArrowUp" && index > 0) onMove(index, index - 1);
      else if (event.key === "ArrowDown" && index < count - 1) onMove(index, index + 1);
      else return;
      event.preventDefault();
    },
    // The browser must not scroll or select text when the drag starts on a touch screen.
    style: { touchAction: "none" } as const,
  });

  const rowRef = (index: number) => (element: HTMLElement | null) => {
    if (element) rows.current.set(index, element);
    else rows.current.delete(index);
  };

  /** Classes for a row: the dragged one is faded and a line marks where it will land. */
  const rowClass = (index: number) => {
    if (!drag) return "";
    if (index === drag.from) return "opacity-40";
    if (index !== drag.to) return "";
    return drag.to < drag.from
      ? "shadow-[inset_0_2px_0_var(--color-accent)]"
      : "shadow-[inset_0_-2px_0_var(--color-accent)]";
  };

  return { dragging: drag !== null, rowRef, handleProps, rowClass };
}
