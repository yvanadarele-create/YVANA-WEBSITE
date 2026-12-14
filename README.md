# Affriee Darele Yvana — personal website

Static site. No framework, no build step beyond one Node script, no
dependencies to install.

## How it works

Everything the site says lives in **`content.mjs`**. `build.mjs` reads it and
writes the HTML, the sitemap and robots.txt. You never edit a `.html` file by
hand — the next build overwrites it.

```
content.mjs   what the site says: name, ventures, photographs, journal entries
build.mjs     turns that into 14 pages
assets/       CSS, fonts, JavaScript, photographs
scripts/      the integrity checker
*.html        generated — do not edit
```

## Changing something

```bash
node build.mjs            # rebuild the pages
node scripts/check-web.mjs .   # verify every link and asset resolves
```

To add a journal entry, add one object to `journal.entries` in `content.mjs`
and rebuild. Same for a venture, a photograph, a navigation link.

## Deploying

Vercel builds this on every push to `main`. `vercel.json` sets the build
command, turns on clean URLs (`/about`, not `/about.html`) and sets the cache
and security headers.

If Vercel is not connected yet: import this repository at vercel.com, accept
the detected settings — `vercel.json` already supplies them — and deploy.

## The domain

Absolute URLs — canonical tags, the sitemap, Open Graph — come from `site.url`
in `content.mjs`, which resolves in this order:

1. `SITE_URL`, once a real domain is bought and set.
2. The Vercel production domain, which Vercel supplies at build time.
3. The per-deployment Vercel URL, for previews.
4. `https://yvana.com`, which only ever applies to a local build.

The placeholder is last on purpose. A canonical tag naming a domain someone
else owns tells a search engine that the real version of the page lives over
there, which would bury this site rather than rank it. On Vercel the site
names its own address and the question does not arise.

When a real domain is bought, set `SITE_URL` in the Vercel project settings,
or change the default in `content.mjs`:

```bash
SITE_URL=https://your-real-domain.com node build.mjs
```

## Two rules this site keeps

1. **Nothing here is invented.** No awards, no revenue, no customers, no
   funding, no qualifications beyond "studies civil engineering". Where a fact
   is unknown the value is `null` and the page shows a visible placeholder
   rather than a plausible guess.
2. **Ambition and achievement stay apart.** Each venture carries a `stage`, and
   the copy is written so a reader cannot mistake something being built for
   something finished.

## Note on the checker

`scripts/check-web.mjs` is a copy of the one in the Harmony Verify repository,
which is where it is maintained. If that one gains a rule, this copy does not
get it until someone copies it across. Worth collapsing to one home when the
site has only one.
