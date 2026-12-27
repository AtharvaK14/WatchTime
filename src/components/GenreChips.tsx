import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { Genre } from "../tmdb";
import { useBackHandler } from "../lib/backHandler";
import { useAnimatedDismiss } from "../lib/useAnimatedDismiss";
import { useDialogFocus } from "../lib/useDialogFocus";
import { useLockBodyScroll } from "../lib/useLockBodyScroll";

const VISIBLE_COUNT = 4;
/** Matches .genre-dialog.is-leaving in index.css. */
const DIALOG_EXIT_MS = 180;

// TMDB's genre list order is roughly alphabetical/ID order, not a
// popularity ranking, there's no TMDB-provided "popularity" field on
// genres themselves. This is a judgment call (not a TMDB-confirmed
// ranking) about which genres are most commonly relevant for a personal
// TV/movie library, used only to decide which chips show up front versus
// behind "+N". Genres not in this list keep their original relative
// order, appended after the ones that matched.
const COMMON_GENRE_PRIORITY = [
  "Drama",
  "Comedy",
  "Action",
  "Action & Adventure",
  "Sci-Fi & Fantasy",
  "Science Fiction",
  "Crime",
  "Animation",
  "Horror",
  "Documentary",
];

function sortByCommonFirst(genres: Genre[]): Genre[] {
  return [...genres].sort((a, b) => {
    const ai = COMMON_GENRE_PRIORITY.indexOf(a.name);
    const bi = COMMON_GENRE_PRIORITY.indexOf(b.name);
    const aRank = ai === -1 ? COMMON_GENRE_PRIORITY.length : ai;
    const bRank = bi === -1 ? COMMON_GENRE_PRIORITY.length : bi;
    return aRank - bRank;
  });
}

/**
 * Every genre, in a dialog over whatever the chips sit in.
 *
 * Portalled to the body. The chips are inside the filter sheet, whose
 * sections keep a filled transform animation after they arrive, and a
 * position: fixed child of such an element is laid out against IT rather than
 * the screen: the dialog came out squeezed into the Genre section, with the
 * Sort section drawn over it.
 */
function GenreDialog({
  genres,
  value,
  onChange,
  onClose,
}: {
  genres: Genre[];
  value: number | null;
  onChange: (id: number | null) => void;
  onClose: () => void;
}) {
  useLockBodyScroll();
  const { closing, requestClose } = useAnimatedDismiss(onClose, DIALOG_EXIT_MS);
  useBackHandler(true, requestClose);
  const dialogRef = useRef<HTMLDivElement>(null);
  useDialogFocus(dialogRef);

  useEffect(() => {
    // Captured and stopped, so Escape closes this and not the filter sheet
    // underneath, which listens on the window too.
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      requestClose();
    }
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [requestClose]);

  const options: { id: number | null; name: string }[] = [{ id: null, name: "All" }, ...genres];

  return createPortal(
    <div
      className={`modal-backdrop ${closing ? "is-leaving" : ""}`}
      onClick={(e) => {
        // React events cross portals: without this the tap would also reach
        // the filter sheet the chips belong to.
        e.stopPropagation();
        requestClose();
      }}
    >
      <div
        ref={dialogRef}
        className={`genre-dialog${closing ? " is-leaving" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby="genre-dialog-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="genre-dialog-head">
          <h3 id="genre-dialog-title">All genres</h3>
          <button type="button" className="genre-dialog-close" onClick={requestClose} aria-label="Close">
            &times;
          </button>
        </div>
        <div className="genre-dialog-scroll">
          <div className="genre-chips">
            {options.map((g) => (
              <button
                key={g.id ?? "all"}
                type="button"
                className={`opt ${value === g.id ? "active" : ""}`}
                aria-pressed={value === g.id}
                onClick={() => {
                  onChange(g.id);
                  requestClose();
                }}
              >
                {g.name}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}

export default function GenreChips({
  genres,
  value,
  onChange,
}: {
  genres: Genre[];
  value: number | null;
  onChange: (id: number | null) => void;
}) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const sorted = sortByCommonFirst(genres);
  const common = sorted.slice(0, VISIBLE_COUNT);
  // A genre picked in the dialog gets a chip of its own beside the common
  // ones. The "+N" button stays its own button: it used to turn into the
  // picked genre's chip, which left nothing that looked like a way back to
  // the full list.
  const picked = value !== null ? sorted.slice(VISIBLE_COUNT).find((g) => g.id === value) : undefined;
  const visible = picked ? [...common, picked] : common;
  const hiddenCount = sorted.length - visible.length;

  return (
    <>
      <div className="genre-chips">
        <button
          type="button"
          className={`opt ${value === null ? "active" : ""}`}
          aria-pressed={value === null}
          onClick={() => onChange(null)}
        >
          All
        </button>
        {visible.map((g) => (
          <button
            key={g.id}
            type="button"
            className={`opt ${value === g.id ? "active" : ""}`}
            aria-pressed={value === g.id}
            onClick={() => onChange(g.id)}
          >
            {g.name}
          </button>
        ))}
        {sorted.length > VISIBLE_COUNT && (
          <button
            type="button"
            className="opt"
            aria-haspopup="dialog"
            aria-label={`Show all genres${hiddenCount > 0 ? `, ${hiddenCount} more` : ""}`}
            onClick={() => setDialogOpen(true)}
          >
            {hiddenCount > 0 ? `+${hiddenCount}` : "All genres"}
          </button>
        )}
      </div>

      {dialogOpen && (
        <GenreDialog genres={sorted} value={value} onChange={onChange} onClose={() => setDialogOpen(false)} />
      )}
    </>
  );
}
