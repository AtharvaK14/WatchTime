// Title search: TMDB's TV and movie results merged into one ranked list.
//
// TMDB answers each medium separately, up to 20 titles a page. The results
// page shows every one of them and can ask for further pages; only the
// autocomplete dropdown is cut short. (Both used to keep the 8 most popular
// titles overall, which hid little-known films even on an exact title match.)

import { searchMoviePage, searchTvShowPage, type MovieSearchResult, type TvSearchResult } from "../tmdb";

export interface TitleMatch {
  kind: "show" | "movie";
  tmdbId: number;
  name: string;
  year: number | null;
  posterPath: string | null;
  popularity: number;
  /** TMDB vote_average, for the rating chip on the result card. */
  rating?: number | null;
}

export interface TitlePage {
  titles: TitleMatch[];
  /** TMDB has a further page for at least one of the two media. */
  hasMore: boolean;
}

/** Rows in the autocomplete dropdown. */
const SUGGESTION_LIMIT = 8;
/** Of those, how many may be there for an exact title rather than for popularity. */
const EXACT_SUGGESTIONS = 4;

/** Case, accents, punctuation and spacing aside, so "Amelie" is "Amélie". */
function comparable(title: string): string {
  return title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^\p{L}\p{N}]/gu, "");
}

function isExact(query: string, title: TitleMatch): boolean {
  const wanted = comparable(query);
  return wanted !== "" && comparable(title.name) === wanted;
}

const yearOf = (date: string | null | undefined) => Number(date?.slice(0, 4)) || null;

/**
 * Titles that are exactly what was typed first, then the rest, each by
 * popularity. Interleaving by popularity rather than grouping by type keeps
 * the most likely match near the top whichever medium it belongs to.
 */
export function rankTitles(query: string, shows: TvSearchResult[], movies: MovieSearchResult[]): TitleMatch[] {
  const titles: TitleMatch[] = [
    ...shows.map((s) => ({
      kind: "show" as const,
      tmdbId: s.id,
      name: s.name,
      year: yearOf(s.first_air_date),
      posterPath: s.poster_path,
      popularity: s.popularity ?? 0,
      rating: s.vote_average,
    })),
    ...movies.map((m) => ({
      kind: "movie" as const,
      tmdbId: m.id,
      name: m.title,
      year: yearOf(m.release_date),
      posterPath: m.poster_path,
      popularity: m.popularity ?? 0,
      rating: m.vote_average,
    })),
  ];
  return titles.sort(
    (a, b) => Number(isExact(query, b)) - Number(isExact(query, a)) || b.popularity - a.popularity
  );
}

/**
 * The few titles the dropdown has room for. Exact matches get only half of
 * it: a common word is the whole title of a dozen obscure films, and those
 * must not push out the well-known title someone is part way through typing.
 */
export function pickSuggestions(query: string, ranked: TitleMatch[]): TitleMatch[] {
  const exact = ranked.filter((t) => isExact(query, t)).slice(0, EXACT_SUGGESTIONS);
  const rest = ranked.filter((t) => !exact.includes(t)).sort((a, b) => b.popularity - a.popularity);
  return [...exact, ...rest].slice(0, SUGGESTION_LIMIT);
}

/** One page of title results, from both media. */
export async function searchTitles(query: string, page = 1): Promise<TitlePage> {
  const [shows, movies] = await Promise.all([searchTvShowPage(query, page), searchMoviePage(query, page)]);
  return {
    titles: rankTitles(query, shows.results, movies.results),
    hasMore: shows.totalPages > page || movies.totalPages > page,
  };
}

/** Adds a page to the list, dropping titles TMDB has repeated across pages. */
export function appendTitles(current: TitleMatch[], next: TitleMatch[]): TitleMatch[] {
  const seen = new Set(current.map((t) => `${t.kind}:${t.tmdbId}`));
  return [...current, ...next.filter((t) => !seen.has(`${t.kind}:${t.tmdbId}`))];
}
