/**
 * Loading placeholders: grey shapes with a slow shimmer, standing in for the
 * real cards while the library or TMDB answers.
 *
 * Each one reuses the real card's frame class (.show-card, .watch-next-row,
 * .card-rail, .show-grid), so the placeholder has exactly the size and spacing
 * of what replaces it and nothing jumps when the content arrives. They are
 * hidden from assistive tech; the container says "Loading" once instead.
 * The shimmer stops under reduced motion (index.css).
 */

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { prefersReducedMotion } from "../lib/useAnimatedDismiss";

/** Content that arrives sooner than this after the skeleton went up just appears. */
const HANDOFF_AFTER_MS = 150;
/** Pieces after this many share its turn, so a long page does not keep cascading off screen. */
const HANDOFF_MAX_STEP = 6;
/** One piece's turn (handoff-piece-in in index.css) and the beat between pieces. */
const HANDOFF_PIECE_MS = 300;
const HANDOFF_STEP_MS = 70;
const HANDOFF_MS = HANDOFF_MAX_STEP * HANDOFF_STEP_MS + HANDOFF_PIECE_MS + 40;

function PosterCardSkeleton() {
  return (
    <div className="show-card skeleton-card" aria-hidden="true">
      <span className="skeleton skeleton-poster" />
      <span className="skeleton-caption">
        <span className="skeleton skeleton-line" style={{ width: "80%" }} />
        <span className="skeleton skeleton-line is-small" style={{ width: "45%" }} />
      </span>
    </div>
  );
}

/** A poster grid (Shows, Movies, Home's Movies to Watch). */
export function PosterGridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div className="show-grid" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <PosterCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** One sideways rail of posters (Discover, For You). */
export function PosterRailSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="card-rail skeleton-rail" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <PosterCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Home's Up Next cards. */
export function UpNextSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div className="watch-next-list" role="status" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="watch-next-row skeleton-card" aria-hidden="true">
          <span className="skeleton skeleton-wn-poster" />
          <span className="skeleton-wn-body">
            <span className="skeleton skeleton-line is-title" style={{ width: "55%" }} />
            <span className="skeleton skeleton-line" style={{ width: "75%" }} />
            <span className="skeleton skeleton-line is-small" style={{ width: "35%" }} />
          </span>
          <span className="skeleton skeleton-tick" />
        </div>
      ))}
    </div>
  );
}

/**
 * Skeleton handoff, as in the reference reel: shows `skeleton` until
 * `ready`, then hands over piece by piece instead of swapping in one frame.
 * The content's pieces arrive top to bottom a beat apart, each wiping in
 * left to right out of a slight blur, and the shimmering placeholder bar in
 * the same spot wipes away with it. Only when the skeleton was up long
 * enough to be seen; content already at hand just appears.
 *
 * Pieces are the content's top-level elements; an element marked
 * data-handoff-group is split into its own children (the details title,
 * subtitle and genre row each take a turn). The content always sits in the
 * same two wrappers (flex columns that take the parent's gap), so ending the
 * reveal never remounts it.
 */
export function SkeletonHandoff({ ready, skeleton, children }: { ready: boolean; skeleton: ReactNode; children: ReactNode }) {
  const [mountedAt] = useState(() => performance.now());
  const [startedReady] = useState(ready);
  const [wasReady, setWasReady] = useState(ready);
  const [revealing, setRevealing] = useState(false);
  if (ready !== wasReady) {
    setWasReady(ready);
    setRevealing(ready && !startedReady && performance.now() - mountedAt >= HANDOFF_AFTER_MS && !prefersReducedMotion());
  }
  useEffect(() => {
    if (!revealing) return;
    const timer = window.setTimeout(() => setRevealing(false), HANDOFF_MS);
    return () => window.clearTimeout(timer);
  }, [revealing]);

  // Number the pieces before the first revealing frame is painted. Each
  // placeholder piece takes the turn of the content piece at its height, so
  // a bar wipes away exactly as what replaces it wipes in.
  const contentRef = useRef<HTMLDivElement>(null);
  const ghostRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!revealing || !content) return;
    const pieces = [...content.children].flatMap((el) => (el instanceof HTMLElement && el.dataset.handoffGroup !== undefined ? [...el.children] : [el]));
    const marked: HTMLElement[] = [];
    const mark = (el: Element, step: number) => {
      if (!(el instanceof HTMLElement)) return;
      el.dataset.handoffPiece = "";
      el.style.setProperty("--handoff-i", String(Math.min(step, HANDOFF_MAX_STEP)));
      marked.push(el);
    };
    pieces.forEach(mark);
    const spans = pieces.map((el) => el.getBoundingClientRect());
    const ghostPieces = ghostRef.current?.firstElementChild?.children ?? [];
    for (const el of ghostPieces) {
      const r = el.getBoundingClientRect();
      const mid = (r.top + r.bottom) / 2;
      let step = spans.findIndex((s) => mid <= s.bottom);
      if (step < 0) step = spans.length - 1;
      mark(el, Math.max(step, 0));
    }
    return () => {
      for (const el of marked) {
        delete el.dataset.handoffPiece;
        el.style.removeProperty("--handoff-i");
      }
    };
  }, [revealing]);

  if (!ready) return <>{skeleton}</>;
  return (
    <div className={`skeleton-handoff${revealing ? " is-revealing" : ""}`}>
      <div className="skeleton-handoff-content" ref={contentRef}>
        {children}
      </div>
      {revealing && (
        <div className="skeleton-handoff-ghost" ref={ghostRef} aria-hidden="true">
          {skeleton}
        </div>
      )}
    </div>
  );
}

/** The details page body while TMDB answers: title, subtitle, chips, synopsis. */
export function DetailsSkeleton() {
  return (
    <div className="details-skeleton" role="status" aria-label="Loading">
      <span className="skeleton skeleton-line is-heading" style={{ width: "70%" }} />
      <span className="skeleton skeleton-line" style={{ width: "45%" }} />
      <span className="skeleton-chip-row" aria-hidden="true">
        <span className="skeleton skeleton-chip" />
        <span className="skeleton skeleton-chip" />
        <span className="skeleton skeleton-chip" />
      </span>
      <span className="skeleton skeleton-line" style={{ width: "100%" }} />
      <span className="skeleton skeleton-line" style={{ width: "96%" }} />
      <span className="skeleton skeleton-line" style={{ width: "60%" }} />
    </div>
  );
}
