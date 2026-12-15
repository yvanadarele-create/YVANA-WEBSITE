/**
 * The latest videos from the YouTube channel, for the creator page.
 *
 * WHY THE RSS FEED AND NOT THE YOUTUBE DATA API. The Data API needs a key,
 * counts against a daily quota, and would put a credential on this
 * deployment that could be stolen or exhausted. The feed below is a public
 * document YouTube publishes for every channel. No key, no quota, no account
 * to lose, and it updates within minutes of an upload.
 *
 * The cost of that choice, stated honestly: the feed carries only the fifteen
 * most recent videos, and no view counts or durations. For "what has she
 * published lately", which is the whole job here, that is everything needed.
 */

const CHANNEL_ID = "UCa0ITSimyZt0leL9-BeshBw";
const FEED = `https://www.youtube.com/feeds/videos.xml?channel_id=${CHANNEL_ID}`;

/** How many to hand the page. Enough to fill the grid, not enough to flood it. */
const MAX = 6;

/**
 * Cached at the edge for ten minutes, and served stale for an hour while a
 * fresh copy is fetched behind it. So a visitor never waits for YouTube, and
 * a YouTube outage shows the last known videos instead of an empty page.
 */
const CACHE = "public, s-maxage=600, stale-while-revalidate=3600";

const json = (status, body, cache) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": cache },
  });

/**
 * A deliberately small reader for one known document shape, rather than an
 * XML parser dependency. The feed is Atom, YouTube's own, and stable.
 */
const between = (s, open, close) => {
  const a = s.indexOf(open);
  if (a === -1) return null;
  const b = s.indexOf(close, a + open.length);
  return b === -1 ? null : s.slice(a + open.length, b);
};

/** Titles arrive XML-escaped. A video called "Q&A" must not render as "Q&amp;A". */
const unescapeXml = (s) =>
  s
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'").replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    // Ampersand last, or an escaped "&amp;lt;" would be decoded twice.
    .replace(/&amp;/g, "&");

export default {
  async fetch() {
    let xml;
    try {
      const res = await fetch(FEED, {
        headers: { accept: "application/atom+xml" },
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`youtube returned ${res.status}`);
      xml = await res.text();
    } catch (err) {
      console.error(`videos: ${err instanceof Error ? err.message : "feed fetch failed"}`);
      // An empty list with a reason, not a 500. The page then says it could
      // not load the videos, which is true, instead of rendering nothing and
      // looking like there are none.
      return json(200, { videos: [], error: "The video feed could not be read." }, "no-store");
    }

    const videos = [];
    for (const entry of xml.split("<entry>").slice(1)) {
      const id = between(entry, "<yt:videoId>", "</yt:videoId>");
      const rawTitle = between(entry, "<title>", "</title>");
      const published = between(entry, "<published>", "</published>");
      // A YouTube id is 11 characters of a known alphabet. Anything else is
      // not one, and is not going into an iframe URL.
      if (!id || !/^[A-Za-z0-9_-]{11}$/.test(id)) continue;
      videos.push({
        id,
        title: rawTitle ? unescapeXml(rawTitle) : "Untitled",
        published: published ?? null,
        thumbnail: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`,
        url: `https://www.youtube.com/watch?v=${id}`,
      });
      if (videos.length >= MAX) break;
    }

    return json(200, { videos, channelId: CHANNEL_ID }, CACHE);
  },
};
