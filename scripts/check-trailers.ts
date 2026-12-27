/**
 * Checks which videos the details page's Trailers row shows, run with
 * `npm run check:trailers`: the filtering and order in lib/trailers.ts, and
 * how many requests it makes, against stubbed TMDB answers.
 */

import "./lib/browser-shims";
import { clearTmdbMemoryCache, type TitleVideo } from "../src/tmdb";
import { loadTrailers, pickTrailers, type TrailerQuery } from "../src/lib/trailers";

localStorage.setItem("tmdb_api_key", "test-key");

const failures: string[] = [];
function expect(label: string, actual: unknown, expected: unknown): void {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  console.log(`${a === e ? "ok   " : "FAIL "} ${label}`);
  if (a !== e) failures.push(`${label}: expected ${e}, got ${a}`);
}

/** Pads a short name to YouTube's 11 characters. */
const id = (name: string) => name.padEnd(11, "_");
function video(name: string, type: string, extra: Partial<TitleVideo> = {}): TitleVideo {
  return { key: id(name), site: "YouTube", name, type, official: true, published_at: "2024-01-01T00:00:00.000Z", ...extra };
}
const names = (videos: TitleVideo[]) => pickTrailers(videos).map((t) => t.name);

expect(
  "official trailers, then official teasers, then unofficial ones",
  names([
    video("fan-teaser", "Teaser", { official: false }),
    video("fan-trailer", "Trailer", { official: false }),
    video("teaser", "Teaser"),
    video("trailer", "Trailer"),
  ]),
  ["trailer", "teaser", "fan-trailer", "fan-teaser"]
);
expect(
  "newest first within a kind",
  names([
    video("old", "Trailer", { published_at: "2022-05-01T00:00:00.000Z" }),
    video("undated", "Trailer", { published_at: null }),
    video("new", "Trailer", { published_at: "2024-05-01T00:00:00.000Z" }),
  ]),
  ["new", "old", "undated"]
);
expect(
  "clips and featurettes only fill a short row, and only official ones",
  names([
    video("clip-1", "Clip"),
    video("clip-2", "Featurette"),
    video("clip-3", "Clip"),
    video("fan-clip", "Clip", { official: false }),
    video("trailer", "Trailer"),
  ]),
  ["trailer", "clip-1", "clip-2"]
);
expect(
  "no promos beside enough trailers",
  names([video("clip", "Clip"), video("a", "Trailer"), video("b", "Trailer"), video("c", "Teaser")]),
  ["a", "b", "c"]
);
expect(
  "other sites, malformed ids, duplicates and spoilers are dropped",
  names([
    video("vimeo", "Trailer", { site: "Vimeo" }),
    video("bad", "Trailer", { key: "../evil?x=1" }),
    video("recap", "Recap"),
    video("bloopers", "Bloopers"),
    video("same", "Trailer"),
    video("same", "Trailer"),
  ]),
  ["same"]
);
expect("at most eight", names(Array.from({ length: 20 }, (_, i) => video(`t${i}`, "Trailer"))).length, 8);

// ---- Requests ---------------------------------------------------------------

let requests: string[] = [];
let answers: Record<string, TitleVideo[]> = {};
let failing = false;
globalThis.fetch = (async (input: string) => {
  const url = new URL(input);
  const path = url.pathname.replace("/3", "") + (url.searchParams.has("language") ? `?${url.searchParams.get("language")}` : "");
  requests.push(path);
  if (failing) return new Response("{}", { status: 500 });
  return new Response(JSON.stringify({ results: answers[path] ?? [] }));
}) as typeof fetch;

async function run(query: TrailerQuery, given: typeof answers): Promise<{ names: string[]; requests: string[] }> {
  requests = [];
  answers = given;
  clearTmdbMemoryCache();
  return { names: (await loadTrailers(query)).map((t) => t.name), requests };
}

expect(
  "one request when the title has trailers",
  await run({ kind: "movie", tmdbId: 1, originalLanguage: "ja" }, { "/movie/1/videos": [video("en", "Trailer")] }),
  { names: ["en"], requests: ["/movie/1/videos"] }
);
requests = [];
await loadTrailers({ kind: "movie", tmdbId: 1, originalLanguage: "ja" });
expect("no request when the page is reopened", requests, []);
expect(
  "a film with nothing in English falls back to its own language",
  await run({ kind: "movie", tmdbId: 2, originalLanguage: "ja" }, { "/movie/2/videos?ja": [video("ja", "Trailer")] }),
  { names: ["ja"], requests: ["/movie/2/videos", "/movie/2/videos?ja"] }
);
expect(
  "a series with none of its own falls back to its first season",
  await run({ kind: "show", tmdbId: 3, originalLanguage: "en", firstSeason: 1 }, { "/tv/3/season/1/videos": [video("s1", "Trailer")] }),
  { names: ["s1"], requests: ["/tv/3/videos", "/tv/3/season/1/videos"] }
);
expect(
  "nothing anywhere is an empty list, not an error",
  await run({ kind: "movie", tmdbId: 4, originalLanguage: "en" }, {}),
  { names: [], requests: ["/movie/4/videos"] }
);
failing = true;
const failed = await run({ kind: "movie", tmdbId: 5 }, {}).then(
  () => "resolved",
  () => "threw"
);
expect("a failed request throws, so it can be retried", failed, "threw");
failing = false;
answers = { "/movie/5/videos": [video("back", "Trailer")] };
expect(
  "and the failure is not remembered",
  (await loadTrailers({ kind: "movie", tmdbId: 5 })).map((t) => t.name),
  ["back"]
);

console.log();
if (failures.length === 0) {
  console.log("All trailer cases pass.");
} else {
  for (const failure of failures) console.log(`FAIL  ${failure}`);
  process.exitCode = 1;
}
