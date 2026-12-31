/**
 * Checks what a title search shows, run with `npm run check:title-search`:
 * the order, the dropdown's cut and paging in lib/titleSearch.ts, against
 * stubbed TMDB answers.
 */

import "./lib/browser-shims";
import type { MovieSearchResult, TvSearchResult } from "../src/tmdb";
import { appendTitles, pickSuggestions, rankTitles, searchTitles } from "../src/lib/titleSearch";
import { formatUserScore } from "../src/lib/ratings";

localStorage.setItem("tmdb_api_key", "test-key");

const failures: string[] = [];
function expect(label: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  console.log(`${a === e ? "ok   " : "FAIL "} ${label}`);
  if (a !== e) failures.push(`${label}: expected ${e}, got ${a}`);
}

const show = (id: number, name: string, popularity: number): TvSearchResult => ({
  id, name, popularity, first_air_date: "2006-03-22", poster_path: null,
});
const movie = (id: number, title: string, popularity: number): MovieSearchResult => ({
  id, title, popularity, release_date: "2011-02-28", poster_path: null,
});

// The reported case: a little-known "Evidence" behind many more popular titles.
const shows = Array.from({ length: 20 }, (_, i) => show(i + 1, `Evidence of Something ${i}`, 50 + i));
const movies = [movie(101, "Evidence", 3), movie(102, "Evidence", 1), movie(103, "Body of Evidence", 40)];
const ranked = rankTitles("evidence", shows, movies);
expect("no result is dropped", ranked.length, 23);
expect("exact titles first, then by popularity", ranked.slice(0, 3).map((t) => t.tmdbId), [101, 102, 20]);
expect("the dropdown includes them and stays at 8 rows", [
  pickSuggestions("evidence", ranked).slice(0, 3).map((t) => t.tmdbId),
  pickSuggestions("evidence", ranked).length,
], [[101, 102, 20], 8]);

const darks = rankTitles("dark", [], [
  ...Array.from({ length: 12 }, (_, i) => movie(i + 1, "Dark", 1)),
  movie(50, "The Dark Knight", 90),
]);
expect("many obscure exact titles leave dropdown room for a popular one",
  pickSuggestions("dark", darks).some((t) => t.tmdbId === 50), true);

expect("accents, case and punctuation do not matter",
  rankTitles("amelie", [], [movie(1, "Amelie Rennt", 9), movie(2, "Amélie!", 1)])[0].tmdbId, 2);
expect("titles in other scripts match exactly",
  rankTitles("기생충", [], [movie(1, "기생충 2", 9), movie(2, "기생충", 1)])[0].tmdbId, 2);

const requested: string[] = [];
globalThis.fetch = (async (input: string | URL | Request) => {
  const url = new URL(String(input));
  const page = Number(url.searchParams.get("page"));
  const tv = url.pathname.endsWith("/tv");
  requested.push(`${tv ? "tv" : "movie"}:${page}`);
  // One page of shows, two of movies; the second repeats a title from the first.
  const results = tv
    ? page === 1 ? [show(1, "A", 5)] : []
    : page === 1 ? [movie(1, "B", 4)] : [movie(1, "B", 4), movie(2, "C", 3)];
  return new Response(JSON.stringify({ page, total_pages: tv ? 1 : 2, results }));
}) as typeof fetch;

const first = await searchTitles("x");
const second = await searchTitles("x", 2);
expect("more is offered while either medium has another page", [first.hasMore, second.hasMore], [true, false]);
expect("both media are asked for each page", requested, ["tv:1", "movie:1", "tv:2", "movie:2"]);
expect("a further page is appended without repeats, and a show and film may share an id",
  appendTitles(first.titles, second.titles).map((t) => t.name), ["A", "B", "C"]);

expect("user score is a rounded percentage, and absent without votes",
  [formatUserScore(5.736), formatUserScore(10), formatUserScore(0), formatUserScore(null)], ["57%", "100%", null, null]);

console.log();
if (failures.length === 0) {
  console.log("All title search cases pass.");
} else {
  for (const failure of failures) console.log(`FAIL  ${failure}`);
  process.exitCode = 1;
}
