/* The feed cannot be fetched from a sandbox with no YouTube access, so the
   fetch is stubbed with a document shaped exactly like YouTube's Atom feed —
   including an escaped title, which is where a naive parser breaks. */
const real = globalThis.fetch;
const FEED = `<?xml version="1.0" encoding="UTF-8"?>
<feed xmlns:yt="http://www.youtube.com/xml/schemas/2015" xmlns="http://www.w3.org/2005/Atom">
 <title>YVQUEEN</title>
 <entry><id>yt:video:dQw4w9WgXcQ</id><yt:videoId>dQw4w9WgXcQ</yt:videoId>
  <title>Building in public &amp; what I got wrong</title>
  <published>2026-12-10T18:00:00+00:00</published></entry>
 <entry><id>yt:video:AbCdEfGhIjK</id><yt:videoId>AbCdEfGhIjK</yt:videoId>
  <title>How I taught myself to code &lt;from zero&gt;</title>
  <published>2026-11-28T09:30:00+00:00</published></entry>
 <entry><id>yt:video:BADID</id><yt:videoId>BADID</yt:videoId>
  <title>Malformed id — must be skipped</title>
  <published>2026-11-01T09:30:00+00:00</published></entry>
</feed>`;

let pass = 0, total = 0;
const t = (label, cond, detail = "") => {
  total++; if (cond) pass++;
  console.log(`${cond ? "ok  " : "FAIL"} ${label}${detail ? "  " + detail : ""}`);
};

globalThis.fetch = async () => new Response(FEED, { status: 200 });
let mod = await import(`../api/videos.js?${Date.now()}`);
let res = await mod.default.fetch();
let body = await res.json();

t("returns 200", res.status === 200);
t("parses the two valid entries", body.videos.length === 2, `got ${body.videos.length}`);
t("skips the malformed id", !body.videos.some(v => v.id === "BADID"));
t("unescapes &amp;", body.videos[0].title === "Building in public & what I got wrong", `"${body.videos[0].title}"`);
t("unescapes &lt; &gt;", body.videos[1].title === "How I taught myself to code <from zero>", `"${body.videos[1].title}"`);
t("builds a thumbnail url", body.videos[0].thumbnail === "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
t("builds a watch url", body.videos[0].url === "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
t("keeps the published date", body.videos[0].published === "2026-12-10T18:00:00+00:00");
t("caches at the edge", /s-maxage=600/.test(res.headers.get("cache-control")));

// YouTube down must not take the page down with it.
globalThis.fetch = async () => new Response("nope", { status: 503 });
mod = await import(`../api/videos.js?${Date.now()}`);
res = await mod.default.fetch();
body = await res.json();
t("a YouTube outage returns 200 and an empty list", res.status === 200 && body.videos.length === 0);
t("says why rather than looking like no videos", typeof body.error === "string" && body.error.length > 0);
t("does not cache a failure", res.headers.get("cache-control") === "no-store");

globalThis.fetch = real;
console.log(`\n${pass}/${total} passed`);
process.exit(pass === total ? 0 : 1);
