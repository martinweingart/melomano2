import { type FormEvent, useEffect, useRef, useState } from "react";
import type { PlaylistInput } from "../api/playlists";

/**
 * Form to create or edit a playlist, in a native modal <dialog> (focus trap, Escape and
 * backdrop come from the browser). It is mounted while open.
 */
export function PlaylistDialog({
  title,
  submitLabel,
  initial,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel: string;
  initial?: PlaylistInput;
  /** Throws to keep the dialog open, showing the error. */
  onSubmit: (input: PlaylistInput) => Promise<unknown>;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState(initial?.name ?? "");
  const [description, setDescription] = useState(initial?.description ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError(undefined);
    try {
      await onSubmit({ name: name.trim(), description: description.trim() || null });
      onClose();
    } catch (cause) {
      setError((cause as Error).message);
      setSaving(false);
    }
  };

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the click only closes on the backdrop; Escape closes natively
    <dialog
      ref={dialog}
      onClose={onClose}
      onClick={(event) => {
        // A click on the backdrop lands on the <dialog> itself.
        if (event.target === dialog.current) dialog.current.close();
      }}
      className="m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-line bg-surface p-0 text-text shadow-2xl backdrop:bg-black/50"
    >
      <form onSubmit={submit} className="flex flex-col gap-4 p-6">
        <h2 className="text-xl font-semibold">{title}</h2>
        <label className="flex flex-col gap-1 text-sm">
          Nombre
          <input
            required
            maxLength={200}
            pattern=".*\S.*"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="rounded-md border border-line bg-bg px-3 py-2 text-base outline-none focus:border-accent"
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          Descripción (opcional)
          <textarea
            rows={3}
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="resize-y rounded-md border border-line bg-bg px-3 py-2 text-base outline-none focus:border-accent"
          />
        </label>
        {error && <p className="text-sm text-red-500">{error}</p>}
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="rounded-full border border-line px-4 py-2 text-sm hover:bg-surface-2"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-accent px-4 py-2 text-sm font-medium text-accent-text hover:brightness-110 disabled:opacity-50"
          >
            {submitLabel}
          </button>
        </div>
      </form>
    </dialog>
  );
}
