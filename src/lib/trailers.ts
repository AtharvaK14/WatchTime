import { getTitleVideos, type TitleVideo } from "../tmdb";

/**
 * Which of a title's videos the details page shows, and in what order.
 *
 * The videos are YouTube's, but the list comes from TMDB, which files each one
 * under the exact title it belongs to. That is what keeps unrelated videos
 * out: a YouTube search for "Dune trailer" has to guess between the 1984 film,
 * the 2021 one and a fan edit, while this asks for a title by its id. It also
 * needs no YouTube key, which an app with no server could not keep private.
 */

export interface Trailer {
  /** YouTube video id. */
  key: string;
  name: string;
  /** "Official trailer", "Teaser", "Featurette"... */
  label: string;
  year: string | null;
}

const MAX_TRAILERS = 8;
/** With fewer trailers and teasers than this, official clips and featurettes fill in. */
const PROMO_FILL_TO = 3;

const PROMO_TYPES = new Set(["Clip", "Featurette"]);
const YOUTUBE_ID = /^[\w-]{11}$/;

/** Lower comes first; null is not shown at all. */
function rank(v: TitleVideo): number | null {
  if (v.type === "Trailer") return v.official ? 0 : 2;
  if (v.type === "Teaser") return v.official ? 1 : 3;
  // Bloopers, recaps and opening credits are not promotion, and recaps spoil.
  // An unofficial clip is anyone's upload.
  if (PROMO_TYPES.has(v.type) && v.official) return 4;
  return null;
}

function labelFor(v: TitleVideo): string {
  if (v.official && v.type === "Trailer") return "Official trailer";
  if (v.official && v.type === "Teaser") return "Official teaser";
  return v.type;
}

/** Official trailers, official teasers, then the rest; newest first within each. */
export function pickTrailers(videos: TitleVideo[]): Trailer[] {
  const seen = new Set<string>();
  const ranked = videos
    .flatMap((video) => {
      const r = rank(video);
      if (r === null || video.site !== "YouTube" || !YOUTUBE_ID.test(video.key) || seen.has(video.key)) return [];
      seen.add(video.key);
      return [{ video, rank: r }];
    })
    .sort((a, b) => a.rank - b.rank || (b.video.published_at ?? "").localeCompare(a.video.published_at ?? ""));

  const trailers = ranked.filter((r) => r.rank < 4);
  const promos = ranked.filter((r) => r.rank === 4).slice(0, Math.max(0, PROMO_FILL_TO - trailers.length));
  return [...trailers, ...promos].slice(0, MAX_TRAILERS).map(({ video }) => ({
    key: video.key,
    name: video.name,
    label: labelFor(video),
    year: video.published_at?.slice(0, 4) || null,
  }));
}

export interface TrailerQuery {
  kind: "show" | "movie";
  tmdbId: number;
  /** ISO 639-1. Where to look next for a title with nothing in English. */
  originalLanguage?: string | null;
  /** Shows only: where to look when the series itself lists none. */
  firstSeason?: number | null;
}

/**
 * The trailers for a title, or [] when TMDB has none. Throws when TMDB could
 * not be asked. One request for nearly every title; the others are only made
 * when the one before found nothing. All of them are kept by the TMDB request
 * layer, so reopening the panel asks for nothing.
 */
export async function loadTrailers({ kind, tmdbId, originalLanguage, firstSeason }: TrailerQuery): Promise<Trailer[]> {
  const own = pickTrailers(await getTitleVideos(kind, tmdbId));
  if (own.length > 0) return own;

  if (originalLanguage && originalLanguage !== "en") {
    const original = pickTrailers(await getTitleVideos(kind, tmdbId, { language: originalLanguage }));
    if (original.length > 0) return original;
  }
  // TMDB often files a series' trailers under a season. The first one, since
  // a later season's trailer gives away the earlier ones.
  if (kind === "show" && firstSeason) return pickTrailers(await getTitleVideos(kind, tmdbId, { season: firstSeason }));
  return [];
}

export const youTubeWatchUrl = (key: string) => `https://www.youtube.com/watch?v=${key}`;
/** 480x360 with the 16:9 picture letterboxed inside; the cards crop the bars. */
export const youTubeThumbnail = (key: string) => `https://i.ytimg.com/vi/${key}/hqdefault.jpg`;
/** YouTube answers a removed video's thumbnail with a grey 120px placeholder. */
export const MISSING_THUMBNAIL_WIDTH = 120;
