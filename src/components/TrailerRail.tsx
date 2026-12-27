import { useEffect, useState } from "react";
import { loadTrailers, MISSING_THUMBNAIL_WIDTH, youTubeThumbnail, type Trailer } from "../lib/trailers";
import { PlayIcon } from "./icons";

/**
 * The Trailers row on the details page: video thumbnails in a row that
 * scrolls sideways, like Cast. Tapping one plays it in the app.
 *
 * The player itself is rendered by the page that owns this row, as a sibling
 * of its .details-page, for the reason given in CastRail.
 */
export default function TrailerRail({
  kind,
  tmdbId,
  originalLanguage,
  firstSeason,
  onPlay,
}: {
  kind: "show" | "movie";
  tmdbId: number;
  originalLanguage: string | null;
  firstSeason: number | null;
  onPlay: (trailer: Trailer) => void;
}) {
  const [trailers, setTrailers] = useState<Trailer[] | "loading" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  // Videos YouTube has since taken down, which TMDB can go on listing.
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());

  useEffect(() => {
    let cancelled = false;
    setTrailers("loading");
    loadTrailers({ kind, tmdbId, originalLanguage, firstSeason })
      .then((found) => !cancelled && setTrailers(found))
      .catch(() => !cancelled && setTrailers("error"));
    return () => {
      cancelled = true;
    };
  }, [kind, tmdbId, originalLanguage, firstSeason, attempt]);

  const shown = Array.isArray(trailers) ? trailers.filter((t) => !gone.has(t.key)) : [];

  return (
    <section className="trailer-section" aria-label="Trailers">
      <h3 className="details-section-title">Trailers</h3>
      {trailers === "loading" ? (
        <div className="trailer-rail is-loading" role="status" aria-label="Loading trailers">
          {[0, 1, 2].map((i) => (
            <span key={i} className="trailer-card" aria-hidden="true">
              <span className="skeleton trailer-thumb" />
              <span className="skeleton skeleton-line" style={{ width: "80%" }} />
              <span className="skeleton skeleton-line is-small" style={{ width: "45%" }} />
            </span>
          ))}
        </div>
      ) : trailers === "error" ? (
        <div className="trailer-message" role="status">
          <span className="muted small">Couldn't load trailers.</span>
          <button type="button" onClick={() => setAttempt((n) => n + 1)}>
            Try again
          </button>
        </div>
      ) : shown.length === 0 ? (
        <p className="muted small trailer-empty">No trailers for this {kind} yet.</p>
      ) : (
        <ul className="trailer-rail">
          {shown.map((t) => (
            <li key={t.key} className="trailer-card">
              <button type="button" className="trailer-open" onClick={() => onPlay(t)} title={t.name}>
                <span className="trailer-thumb">
                  <img
                    src={youTubeThumbnail(t.key)}
                    alt=""
                    loading="lazy"
                    onLoad={(e) => {
                      if (e.currentTarget.naturalWidth <= MISSING_THUMBNAIL_WIDTH) setGone((g) => new Set(g).add(t.key));
                    }}
                    // Offline or blocked: the plain card still plays.
                    onError={(e) => (e.currentTarget.style.visibility = "hidden")}
                  />
                  <span className="trailer-play" aria-hidden="true">
                    <PlayIcon size={20} />
                  </span>
                </span>
                <span className="sr-only">Play </span>
                <span className="trailer-name">{t.name}</span>
                <span className="trailer-meta">{[t.label, t.year].filter(Boolean).join(" · ")}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
