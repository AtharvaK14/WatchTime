import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useIsMobile } from "../lib/useIsMobile";
import { useLockBodyScroll } from "../lib/useLockBodyScroll";
import { useBackHandler } from "../lib/backHandler";
import { useAnimatedDismiss } from "../lib/useAnimatedDismiss";
import { useSwipeDismiss } from "../lib/useSwipeDismiss";

/** Matches the .filter-sheet.is-leaving animation duration in index.css. */
const FILTER_SHEET_EXIT_MS = 220;

interface Props {
  resultCount: number;
  /** What the results are, singular ("show", "movie"), for "Show 12 shows". */
  noun: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Puts every filter back to the page's default. Disabled while they already are. */
  onReset: () => void;
  canReset: boolean;
  /**
   * The phone's "Filters" button. Off where the page opens the sheet from
   * somewhere else (the Shows and Movies bottom dock).
   */
  showTrigger?: boolean;
  /**
   * The button that opened the sheet, if it was not the sheet's own trigger
   * (the Shows and Movies dock's filter button). The sheet grows out of it
   * and shrinks back into it.
   */
  origin?: HTMLElement | null;
  children: ReactNode;
}

/**
 * One labelled category of filters (status, genre, sort), used by both
 * Library.tsx and Movies.tsx so the two menus are organised identically.
 *
 * The wrapper is `display: contents` outside the sheet, which is what keeps
 * the desktop layout byte-for-byte what it was: the controls stay direct flex
 * children of .filters-row and the heading is hidden. Inside the mobile sheet
 * the wrapper becomes a real block with a heading and a divider above it, so
 * the menu reads as three groups instead of one continuous list.
 *
 * Grouping only — it adds no state and removes no filter.
 */
export function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="filter-group">
      <h3 className="filter-group-title">{title}</h3>
      <div className="filter-group-body">{children}</div>
    </div>
  );
}

/**
 * Wraps the filter controls shared by Library.tsx and Movies.tsx.
 * Desktop: transparent passthrough, renders children exactly where they
 * were before, no behavior change at all.
 * Mobile: replaces the old pattern of three <select> elements shrunk to
 * share one row (a real usability problem: small touch targets, hard to
 * scan) with a single "Filters" trigger that opens a bottom sheet
 * containing the same, unmodified controls, now full-width and easy to tap.
 */
export default function FilterSheet({
  resultCount,
  noun,
  open,
  onOpenChange,
  onReset,
  canReset,
  showTrigger = true,
  origin = null,
  children,
}: Props) {
  const isMobile = useIsMobile();
  const triggerRef = useRef<HTMLButtonElement>(null);

  if (!isMobile) {
    return <>{children}</>;
  }

  return (
    <>
      {showTrigger && (
        <button type="button" ref={triggerRef} className="filter-sheet-trigger" onClick={() => onOpenChange(true)}>
          <span className="filter-sheet-trigger-dot" />
          Filters
        </button>
      )}
      {open && (
        <FilterSheetOverlay
          resultCount={resultCount}
          noun={noun}
          onReset={onReset}
          canReset={canReset}
          origin={origin ?? triggerRef.current}
          onClose={() => onOpenChange(false)}
        >
          {children}
        </FilterSheetOverlay>
      )}
    </>
  );
}

function FilterSheetOverlay({
  resultCount,
  noun,
  onReset,
  canReset,
  origin,
  onClose,
  children,
}: {
  resultCount: number;
  noun: string;
  onReset: () => void;
  canReset: boolean;
  origin: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
}) {
  useLockBodyScroll();
  // The sheet slides away rather than being deleted from under the finger.
  // Every dismissal route goes through requestClose so they animate alike.
  const { closing, requestClose } = useAnimatedDismiss(onClose, FILTER_SHEET_EXIT_MS);
  useBackHandler(true, requestClose); // Android back closes the filter sheet
  // Swipe down closes it too, as its handle promises. Only from the top of
  // the options, so scrolling a long list back up is never a close.
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  // A swipe already carries the sheet downward, so it keeps the plain slide
  // out instead of being pulled back into the button.
  const [swiped, setSwiped] = useState(false);
  useSwipeDismiss(sheetRef, scrollRef, true, () => {
    setSwiped(true);
    requestClose();
  });

  // Origin-aware: the sheet grows out of the button that opened it, scaling
  // up about that button's centre, rather than rising from nowhere. Measured
  // before the first paint; without a visible origin it slides up as before.
  const [growth, setGrowth] = useState<CSSProperties | null>(null);
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet || !origin?.isConnected) return;
    const b = origin.getBoundingClientRect();
    if (b.width === 0) return;
    // The entrance keyframes transform the sheet; measure where it rests.
    sheet.style.animation = "none";
    const s = sheet.getBoundingClientRect();
    sheet.style.animation = "";
    const x = b.left + b.width / 2 - s.left;
    const y = b.top + b.height / 2 - s.top;
    setGrowth({
      "--origin-x": `${Math.round(x)}px`,
      "--origin-y": `${Math.round(y)}px`,
    } as CSSProperties);
    // Measured once, at opening; the origin does not move while the sheet is up.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") requestClose();
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [requestClose]);

  return (
    <div className={`modal-backdrop ${closing ? "is-leaving" : ""}`} onClick={requestClose}>
      <div
        ref={sheetRef}
        className={`filter-sheet${growth ? " is-from-origin" : ""}${swiped ? " is-swiped" : ""}${closing ? " is-leaving" : ""}`}
        style={growth ?? undefined}
        role="dialog"
        aria-modal="true"
        aria-labelledby="filter-sheet-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="filter-sheet-handle" aria-hidden="true">
          <div className="sheet-drag-handle-bar" />
        </div>
        <div className="filter-sheet-head">
          <h2 id="filter-sheet-title">Filters</h2>
          <button type="button" className="filter-sheet-reset" onClick={onReset} disabled={!canReset}>
            Reset
          </button>
        </div>
        <div className="filter-sheet-scroll" ref={scrollRef}>
          <div className="filter-sheet-body">{children}</div>
        </div>
        <div className="filter-sheet-foot">
          <button type="button" className="filter-sheet-apply" onClick={requestClose}>
            Show {resultCount} {noun}
            {resultCount === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </div>
  );
}
