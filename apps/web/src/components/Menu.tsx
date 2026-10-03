import {
  type CSSProperties,
  createContext,
  type KeyboardEvent,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";

const CloseContext = createContext<() => void>(() => {});

// Space kept free at the bottom of the window for the player bar.
const PLAYER_BAR = 88;
const GAP = 4;

/**
 * A button that opens a list of actions. The list is rendered in a portal with fixed
 * position, so rows with overflow hidden do not clip it, and opens upwards when there is
 * no room below. It closes on a click outside, Escape, scrolling or choosing an item.
 */
export function Menu({
  label,
  trigger,
  className = "",
  children,
}: {
  label: string;
  trigger: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ visibility: "hidden" });

  const close = () => setOpen(false);

  // Measure after every render while open: the content can change (e.g. a submenu).
  useLayoutEffect(() => {
    if (!open || !button.current || !panel.current) return;
    const anchor = button.current.getBoundingClientRect();
    const { width, height } = panel.current.getBoundingClientRect();
    const roomBelow = window.innerHeight - PLAYER_BAR - anchor.bottom;
    const top =
      roomBelow >= height + GAP || anchor.top < height + GAP
        ? anchor.bottom + GAP
        : anchor.top - height - GAP;
    const left = Math.min(Math.max(anchor.right - width, 8), window.innerWidth - width - 8);
    setStyle((current) => (current.top === top && current.left === left ? current : { top, left }));
  });

  useEffect(() => {
    if (!open) {
      setStyle({ visibility: "hidden" });
      return;
    }
    const close = () => setOpen(false);
    // Once positioned (it starts hidden until measured).
    const frame = requestAnimationFrame(() =>
      panel.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus(),
    );
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panel.current?.contains(target) && !button.current?.contains(target)) close();
    };
    const onScroll = (event: Event) => {
      if (!panel.current?.contains(event.target as Node)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" || event.key === "Tab") {
      event.preventDefault();
      close();
      button.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const items = [...(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
      const at = items.indexOf(document.activeElement as HTMLElement);
      const step = event.key === "ArrowDown" ? 1 : -1;
      items[(at + step + items.length) % items.length]?.focus();
    }
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className={className}
      >
        {trigger}
      </button>
      {open &&
        createPortal(
          <div
            ref={panel}
            role="menu"
            onKeyDown={onKeyDown}
            style={style}
            className="fixed z-30 max-h-[60vh] w-64 overflow-y-auto rounded-lg border border-line bg-surface py-1 shadow-xl"
          >
            <CloseContext value={close}>{children}</CloseContext>
          </div>,
          document.body,
        )}
    </>
  );
}

/** An action of the menu. It closes the menu unless `keepOpen` (e.g. to open a submenu). */
export function MenuItem({
  onSelect,
  keepOpen,
  danger,
  children,
}: {
  onSelect: () => void;
  keepOpen?: boolean;
  danger?: boolean;
  children: ReactNode;
}) {
  const close = useContext(CloseContext);
  return (
    <button
      type="button"
      role="menuitem"
      onClick={() => {
        if (!keepOpen) close();
        onSelect();
      }}
      className={`flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-surface-2 focus:bg-surface-2 focus:outline-none ${
        danger ? "text-red-500" : ""
      }`}
    >
      {children}
    </button>
  );
}

export function MenuSeparator() {
  return <hr className="my-1 border-line" />;
}

export function MenuLabel({ children }: { children: ReactNode }) {
  return <p className="px-3 pt-2 pb-1 text-xs font-semibold text-muted uppercase">{children}</p>;
}
