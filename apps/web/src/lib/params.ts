import { useParams, useSearchParams } from "react-router";

/** The numeric `:id` of the current route (NaN if it is not a number). */
export function useIdParam(): number {
  const { id } = useParams();
  return Number(id);
}

/** A choice stored in the URL (?name=value), so it survives back/forward and reloads. */
export function useChoiceParam<T extends string>(name: string, options: Record<T, string>) {
  const [params, setParams] = useSearchParams();
  const keys = Object.keys(options) as T[];
  const raw = params.get(name);
  const value = keys.includes(raw as T) ? (raw as T) : (keys[0] as T);
  const setValue = (next: T) =>
    setParams(
      (current) => {
        const updated = new URLSearchParams(current);
        if (next === keys[0]) updated.delete(name);
        else updated.set(name, next);
        return updated;
      },
      { replace: true },
    );
  return [value, setValue] as const;
}
