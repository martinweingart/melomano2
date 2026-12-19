import { useEffect, useState } from "react";
import { NavLink, Outlet, ScrollRestoration, useLocation, useNavigate } from "react-router";
import { type Mode, SECTION_LABELS, useMode } from "../lib/mode";
import { PlayerBar } from "../player/PlayerBar";
import { SearchIcon } from "./icons";
import { ScanButton } from "./ScanButton";

const LINKS = [
  { to: "/albums", label: "Álbumes" },
  { to: "/artists", label: "Artistas" },
  { to: "/tracks", label: "Canciones" },
  { to: "/genres", label: "Géneros" },
  { to: "/playlists", label: "Playlists" },
  { to: "/queue", label: "Cola" },
];

export function Layout() {
  return (
    <div className="min-h-screen pb-24 md:pl-56">
      <aside className="z-10 flex items-center gap-2 border-b border-line bg-bg px-4 py-3 md:fixed md:inset-y-0 md:left-0 md:w-56 md:flex-col md:items-stretch md:border-r md:border-b-0 md:py-6">
        <NavLink to="/" className="mb-6 hidden items-center gap-2 px-2 text-xl font-bold md:flex">
          <img src="/favicon.svg" alt="" className="size-7" />
          Melómano
        </NavLink>
        <ModeSwitch />
        <nav className="flex min-w-0 flex-1 gap-1 overflow-x-auto md:flex-none md:flex-col">
          {LINKS.map(({ to, label }) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap ${
                  isActive ? "bg-surface-2 text-text" : "text-muted hover:text-text"
                }`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <ScanButton />
      </aside>
      <div className="mx-auto max-w-7xl px-4 py-4 md:px-8">
        <SearchBox />
        <main className="mt-6">
          <Outlet />
        </main>
      </div>
      <PlayerBar />
      <ScrollRestoration />
    </div>
  );
}

/** Changes between the catalog and classical music, with their own colors. */
function ModeSwitch() {
  const { mode, setMode, hasClassical } = useMode();
  const location = useLocation();
  const navigate = useNavigate();
  if (!hasClassical) return null;

  const change = (next: Mode) => {
    if (next === mode) return;
    setMode(next);
    // What is open may not be in the other mode: go to its list.
    const list = /^\/(albums|artists|genres)\/\d+/.exec(location.pathname)?.[1];
    if (list) navigate(`/${list}`);
  };

  return (
    <div className="flex shrink-0 rounded-full bg-surface-2 p-1 md:mb-4">
      {(["main", "classical"] as const).map((option) => (
        <button
          key={option}
          type="button"
          aria-pressed={mode === option}
          onClick={() => change(option)}
          className={`flex-1 rounded-full px-3 py-1 text-sm font-medium ${
            mode === option ? "bg-accent text-accent-text" : "text-muted hover:text-text"
          }`}
        >
          {SECTION_LABELS[option]}
        </button>
      ))}
    </div>
  );
}

/** Searches as you type: the text lives in the /search?q= URL so results can be linked. */
function SearchBox() {
  const location = useLocation();
  const navigate = useNavigate();
  const onSearch = location.pathname === "/search";
  const urlQuery = onSearch ? (new URLSearchParams(location.search).get("q") ?? "") : "";
  const [value, setValue] = useState(urlQuery);

  // Follow the URL when it changes from outside (back button, leaving the search page).
  useEffect(() => setValue(urlQuery), [urlQuery]);

  return (
    <label className="flex max-w-md items-center gap-2 rounded-full border border-line bg-surface px-4 py-2 focus-within:border-accent">
      <SearchIcon className="shrink-0 text-muted" />
      <input
        type="search"
        value={value}
        placeholder="Buscar artistas, álbumes, canciones…"
        aria-label="Buscar"
        onChange={(e) => {
          setValue(e.target.value);
          const q = e.target.value;
          navigate(q ? `/search?q=${encodeURIComponent(q)}` : "/search", { replace: onSearch });
        }}
        className="w-full bg-transparent outline-none placeholder:text-muted"
      />
    </label>
  );
}
