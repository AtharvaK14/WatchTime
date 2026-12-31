import { useEffect, useState } from "react";
import {
  getPopularTvShows,
  getPopularMovies,
  getUpcomingMovies,
  getRecentlyAvailableAtHome,
  hasApiKey,
  type TvSearchResult,
  type MovieSearchResult,
} from "../tmdb";
import DetailsPanel from "../components/DetailsPanel";
import TitleCard from "../components/TitleCard";
import UniversalSearch, { type SearchResults } from "../components/UniversalSearch";
import { appendTitles, searchTitles, type TitleMatch } from "../lib/titleSearch";
import { useLibraryIds } from "../lib/useLibraryIds";
import { useIsMobile } from "../lib/useIsMobile";
import { PosterRailSkeleton } from "../components/Skeleton";

/** "2026-03-14" -> 2026. Null for a missing or empty TMDB date. */
function yearOf(date: string | null | undefined): number | null {
  return Number(date?.slice(0, 4)) || null;
}

function ShowRow({
  items,
  onOpen,
  inLibrary,
  showTypeTag = false,
}: {
  items: TvSearchResult[];
  onOpen: (id: number) => void;
  inLibrary: Set<number>;
  /** Only true in sections whose own heading does not already say what these are. */
  showTypeTag?: boolean;
}) {
  return (
    <div className="card-rail">
      {items.map((r) => (
        <TitleCard
          key={r.id}
          kind="show"
          tmdbId={r.id}
          name={r.name}
          year={yearOf(r.first_air_date)}
          posterPath={r.poster_path}
          rating={r.vote_average}
          kindTag={showTypeTag ? "Series" : undefined}
          inLibrary={inLibrary.has(r.id)}
          onOpen={() => onOpen(r.id)}
        />
      ))}
    </div>
  );
}

function MovieRow({
  items,
  onOpen,
  inLibrary,
  showTypeTag = false,
}: {
  items: MovieSearchResult[];
  onOpen: (id: number) => void;
  inLibrary: Set<number>;
  showTypeTag?: boolean;
}) {
  return (
    <div className="card-rail">
      {items.map((r) => (
        <TitleCard
          key={r.id}
          kind="movie"
          tmdbId={r.id}
          name={r.title}
          year={yearOf(r.release_date)}
          posterPath={r.poster_path}
          rating={r.vote_average}
          kindTag={showTypeTag ? "Film" : undefined}
          inLibrary={inLibrary.has(r.id)}
          onOpen={() => onOpen(r.id)}
        />
      ))}
    </div>
  );
}

/** Title matches shown before "Show more" when a list of mood matches follows them. */
const TITLES_ABOVE_MOOD = 8;

/** Search results: title matches, plus mood matches when the query described one. */
function Results({
  results,
  onOpen,
  library,
}: {
  results: SearchResults;
  onOpen: (kind: "show" | "movie", tmdbId: number) => void;
  library: { shows: Set<number>; movies: Set<number> };
}) {
  // Pages past the first, loaded by "Show more". Kept here rather than in
  // `results`, which a mood search replaces when its matches arrive.
  const [extra, setExtra] = useState<{ titles: TitleMatch[]; page: number; hasMore: boolean }>({
    titles: [],
    page: 1,
    hasMore: results.hasMoreTitles,
  });
  const [expanded, setExpanded] = useState(!results.moodAttempted);
  const [loadingMore, setLoadingMore] = useState(false);
  const [moreError, setMoreError] = useState<string | null>(null);

  const allTitles = appendTitles(results.titles, extra.titles);
  const titles = expanded ? allTitles : allTitles.slice(0, TITLES_ABOVE_MOOD);
  const canShowMore = titles.length < allTitles.length || extra.hasMore;

  async function showMore() {
    // The rest of what is already here comes before another request.
    setExpanded(true);
    if (titles.length < allTitles.length) return;
    setLoadingMore(true);
    setMoreError(null);
    try {
      const page = extra.page + 1;
      const next = await searchTitles(results.query, page);
      setExtra((prev) => ({ titles: appendTitles(prev.titles, next.titles), page, hasMore: next.hasMore }));
    } catch (e) {
      setMoreError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoadingMore(false);
    }
  }

  const nothing = results.titles.length === 0 && results.mood.length === 0;
  const owned = (kind: "show" | "movie", tmdbId: number) =>
    (kind === "show" ? library.shows : library.movies).has(tmdbId);
  // Search mixes shows and films under one heading, so every result carries
  // the type in its caption ("2024 · Series"), exactly as Trending does.
  const kindTag = (kind: "show" | "movie") => (kind === "show" ? "Series" : "Film");
  return (
    <>
      {results.titles.length > 0 && (
        <>
          <h2 className="section-title">Titles</h2>
          <div className="show-grid">
            {titles.map((t) => (
              <TitleCard
                key={`${t.kind}:${t.tmdbId}`}
                kind={t.kind}
                tmdbId={t.tmdbId}
                name={t.name}
                year={t.year}
                posterPath={t.posterPath}
                rating={t.rating}
                kindTag={kindTag(t.kind)}
                inLibrary={owned(t.kind, t.tmdbId)}
                onOpen={() => onOpen(t.kind, t.tmdbId)}
              />
            ))}
          </div>
          {moreError && <p className="status-error">Couldn't load more titles: {moreError}</p>}
          {canShowMore && (
            <div className="search-more">
              <button onClick={showMore} disabled={loadingMore}>
                {loadingMore ? "Loading..." : "Show more"}
              </button>
            </div>
          )}
        </>
      )}

      {results.moodAttempted && (
        <>
          <h2 className="section-title">Matching your description</h2>
          {results.moodMessage && <p className="muted small">{results.moodMessage}</p>}
          {results.mood.length === 0 && !results.moodMessage && (
            <p className="muted small">Still looking...</p>
          )}
          {results.mood.length > 0 && (
            <div className="show-grid">
              {results.mood.map((m) => (
                <TitleCard
                  key={`${m.kind}:${m.tmdbId}`}
                  kind={m.kind}
                  tmdbId={m.tmdbId}
                  name={m.name}
                  year={m.year}
                  posterPath={m.posterPath}
                  rating={m.rating}
                  kindTag={kindTag(m.kind)}
                  // The live sets alone, not m.inLibrary as well. That is the
                  // search index's answer from when the search ran, and OR-ing
                  // it in kept a title removed through the panel this page
                  // opens on top of itself marked as owned until the next search.
                  inLibrary={owned(m.kind, m.tmdbId)}
                  onOpen={() => onOpen(m.kind, m.tmdbId)}
                />
              ))}
            </div>
          )}
        </>
      )}

      {nothing && !results.moodAttempted && <p className="muted">No results for "{results.query}".</p>}
    </>
  );
}

/**
 * The four shelves as last loaded, kept for the life of the app. The page is
 * rebuilt every time the tab is opened; without this each visit drew
 * skeletons first, even when the lists themselves were already cached.
 */
let lastShelves: {
  popularShows: TvSearchResult[];
  popularMovies: MovieSearchResult[];
  upcomingMovies: MovieSearchResult[];
  atHomeMovies: MovieSearchResult[];
} | null = null;

export default function AddTitle() {
  const [results, setResults] = useState<SearchResults | null>(null);
  const isMobile = useIsMobile();
  const [openDetails, setOpenDetails] = useState<{ kind: "show" | "movie"; tmdbId: number } | null>(null);

  // Start from the shelves as last loaded (lastShelves), so coming back to
  // this tab draws them at once instead of skeletons first.
  const [popularShows, setPopularShows] = useState<TvSearchResult[] | null>(() => lastShelves?.popularShows ?? null);
  const [popularMovies, setPopularMovies] = useState<MovieSearchResult[] | null>(() => lastShelves?.popularMovies ?? null);
  const [upcomingMovies, setUpcomingMovies] = useState<MovieSearchResult[] | null>(() => lastShelves?.upcomingMovies ?? null);
  const [atHomeMovies, setAtHomeMovies] = useState<MovieSearchResult[] | null>(() => lastShelves?.atHomeMovies ?? null);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  const library = useLibraryIds();

  useEffect(() => {
    if (!hasApiKey()) return;
    let cancelled = false;
    async function loadDiscovery() {
      try {
        const [pop_s, pop_m, up_m, home_m] = await Promise.all([
          getPopularTvShows(),
          getPopularMovies(),
          getUpcomingMovies(),
          getRecentlyAvailableAtHome(),
        ]);
        lastShelves = { popularShows: pop_s, popularMovies: pop_m, upcomingMovies: up_m, atHomeMovies: home_m };
        if (cancelled) return;
        setPopularShows(pop_s);
        setPopularMovies(pop_m);
        setUpcomingMovies(up_m);
        setAtHomeMovies(home_m);
      } catch (e) {
        // With shelves already on screen a failed refresh is not worth an
        // error: they stay as they are.
        if (!cancelled && !lastShelves) setDiscoverError(e instanceof Error ? e.message : String(e));
      }
    }
    loadDiscovery();
    return () => {
      cancelled = true;
    };
  }, []);

  const searching = results !== null;

  return (
    <div className="panel">
      <h1 className="sr-only">Discover</h1>

      <UniversalSearch
        onOpen={(kind, tmdbId) => setOpenDetails({ kind, tmdbId })}
        onResults={setResults}
        onClear={() => setResults(null)}
        // Phones: the search lives in the bottom dock, in reach of the thumb.
        docked={isMobile}
      />

      {!hasApiKey() && <p className="status-error">Add your TMDB API key on the Settings page to search or browse.</p>}

      {searching ? (
        <Results
          // A new query starts again from its own first page.
          key={results.query}
          results={results}
          library={library}
          onOpen={(kind, tmdbId) => setOpenDetails({ kind, tmdbId })}
        />
      ) : (
        hasApiKey() && (
          <div className="discover-sections">
            {discoverError && <p className="status-error">Couldn't load suggestions: {discoverError}</p>}

            {/* Personalised recommendations now live on their own For You
                tab; this page is search plus the same-for-everyone rails.

                Trending is the ONLY rail that carries the TV/Film tag. It
                renders a grid of shows immediately followed by a grid of
                movies under a single heading, so without a per-card marker
                the two read as one continuous wall of posters. Every rail
                below it is single-type and its heading already says so; a tag
                repeating that on every card is clutter, not context. */}
            <h2 className="section-title">Trending this week</h2>
            {!popularShows ? (
              <PosterRailSkeleton />
            ) : (
              <ShowRow
                items={popularShows.slice(0, 10)}
                inLibrary={library.shows}
                showTypeTag
                onOpen={(id) => setOpenDetails({ kind: "show", tmdbId: id })}
              />
            )}

            {!popularMovies ? (
              <PosterRailSkeleton />
            ) : (
              <MovieRow
                items={popularMovies.slice(0, 10)}
                inLibrary={library.movies}
                showTypeTag
                onOpen={(id) => setOpenDetails({ kind: "movie", tmdbId: id })}
              />
            )}

            <h2 className="section-title">Upcoming movies</h2>
            {!upcomingMovies ? (
              <PosterRailSkeleton />
            ) : (
              <MovieRow
                items={upcomingMovies.slice(0, 10)}
                inLibrary={library.movies}
                onOpen={(id) => setOpenDetails({ kind: "movie", tmdbId: id })}
              />
            )}

            <h2 className="section-title">Recently available at home</h2>
            {!atHomeMovies ? (
              <PosterRailSkeleton />
            ) : atHomeMovies.length === 0 ? (
              <p className="muted small">Nothing found in the last 45 days.</p>
            ) : (
              <MovieRow
                items={atHomeMovies.slice(0, 10)}
                inLibrary={library.movies}
                onOpen={(id) => setOpenDetails({ kind: "movie", tmdbId: id })}
              />
            )}
          </div>
        )
      )}

      {openDetails && (
        <DetailsPanel kind={openDetails.kind} tmdbId={openDetails.tmdbId} onClose={() => setOpenDetails(null)} />
      )}
    </div>
  );
}
