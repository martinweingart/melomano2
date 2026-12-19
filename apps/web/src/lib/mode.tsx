import type { Section } from "@melomano/api-types";
import { createContext, type ReactNode, useContext, useLayoutEffect, useState } from "react";
import { useSections } from "../api/queries";

/** The part of the library being browsed. Albums on trial show in both modes. */
export type Mode = Exclude<Section, "trial">;

export const SECTION_LABELS: Record<Section, string> = {
  main: "Discos",
  classical: "Clásica",
  trial: "En prueba",
};

const STORAGE_KEY = "melomano.mode";

interface ModeState {
  mode: Mode;
  setMode: (mode: Mode) => void;
  /** Whether the server has a folder for classical music; without it there is one mode. */
  hasClassical: boolean;
}

const ModeContext = createContext<ModeState | null>(null);

/** Keeps the mode in this browser and sets the colors of the page (see index.css). */
export function ModeProvider({ children }: { children: ReactNode }) {
  const sections = useSections();
  const [saved, setSaved] = useState<Mode>(() =>
    localStorage.getItem(STORAGE_KEY) === "classical" ? "classical" : "main",
  );
  const classical = sections.data?.find((section) => section.id === "classical");
  const hasClassical =
    classical !== undefined && (classical.configured || classical.albumCount > 0);
  // Until the server answers, trust the saved one.
  const mode = sections.data && !hasClassical ? "main" : saved;

  useLayoutEffect(() => {
    document.documentElement.dataset.mode = mode;
  }, [mode]);

  const setMode = (next: Mode) => {
    localStorage.setItem(STORAGE_KEY, next);
    setSaved(next);
  };

  return <ModeContext value={{ mode, setMode, hasClassical }}>{children}</ModeContext>;
}

export function useMode(): ModeState {
  const state = useContext(ModeContext);
  if (!state) throw new Error("useMode must be used inside ModeProvider");
  return state;
}
