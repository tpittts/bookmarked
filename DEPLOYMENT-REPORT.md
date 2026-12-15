# Bookmarked. Phase 4.3: Beta deployment report

**Status: ready to deploy.** The approved Phase 4.2.1 application (artifact version 1797292968-7cbe) is packaged as a standalone Vite project for GitHub and Vercel. All 235 automated checks pass against the production build, served with the same security headers Vercel will send. The artwork is pixel-identical to the approved version.

## What changed, and what didn't

The application code is the approved code. Before any identity edits, the new Vite build produced an `index.html` **byte-for-byte identical** to the approved artifact. The changes after that are limited to deployment and site identity:

| Area | Change | Why |
|---|---|---|
| Build | Vite 8 project. `vite.config.js` assembles `src/parts/` in the approved order, the same way the old `build.sh` did. No React: the app never used it, and adding it would have meant a rebuild. | Standalone, reproducible build |
| Fonts | `fonts.js` served unchanged from `public/` | The same embedded fonts drive the screen and the PNG export, so slides render identically |
| Page title | `Bookmarked. — Your reading life, recapped.` | Requested |
| Head tags | Description, Open Graph and Twitter card tags, theme colour, favicon (SVG with a dark-mode version, plus PNG), Apple touch icon, web manifest. The artifact-only `claude:search` tag was removed. | Site identity and sharing |
| Social image | `og-image.png` (1200 × 630): the wordmark and tagline beside the app's own four start-screen covers (fictional demo) | Link previews |
| Beta | A small outlined "Beta" label after the tagline, hidden below 480 px so the phone header stays on one line exactly as approved. The footer also says "Bookmarked. Beta". | Discreet beta designation |
| Storage notice | A quiet site footer: data stays in this browser, doesn't sync, clearing site data erases it, back up to keep a copy. My Library's save line now adds "doesn't sync to other devices." | Clear local-storage and backup notice |
| Network wording | Three messages that named "the claude.ai page" now say "this page's security settings". They only appear if a browser blocks Open Library. | Accuracy outside Claude |
| Security | `vercel.json` adds a Content-Security-Policy allowing only the site itself and Open Library (including archive.org, where covers are actually served from), plus nosniff, no-referrer, frame blocking and a Permissions-Policy | Defence in depth |
| Privacy | `.gitignore` excludes CSVs, backups, slide downloads and `.env` files. `npm run check:privacy` fails if any of them, or anything that looks like an API key, is in the folder. | No personal data in the repository |

The artifact's `window.claude` download bridge is kept. Outside Claude it falls back to normal browser downloads, as it was designed to, so nothing needed replacing.

## Verification

All checks ran in headless Chrome against `dist/`, served by `tests/serve.mjs` with the headers from `vercel.json`. Open Library was answered from recorded real responses. Covers and the archive.org host were included, so the Content-Security-Policy was tested for every host the app contacts.

| Requirement | Result | Evidence |
|---|---|---|
| Production build succeeds | ✅ | `npm ci && npm run build` from a clean copy of the ZIP contents; output matches the working build |
| Loads independently | ✅ | Deploy check: HTTP 200, no page errors, no CSP violations |
| Fonts and assets load | ✅ | All 10 font families report loaded; 7 static assets return 200 |
| External book search | ✅ | Search, edition picker and ISBN search (4.1 suite, scenario C). **Live check:** Open Library search, editions and cover requests all succeeded from a normal Chrome browser today. |
| Metadata enrichment | ✅ | "Find missing details" runs and finishes; review list and edition choice (4.1 scenario E) |
| CSV imports | ✅ | Goodreads, StoryGraph, generic and difficult-format CSVs; repeat import, undo (4.1 scenarios A, B, D, G–J) |
| Local persistence | ✅ | Library survives reload (IndexedDB); drafts persist |
| JSON backup and restore | ✅ | Backup downloads every book; restores into an empty browser; bad and newer-format files are rejected clearly |
| Covers render | ✅ | Looked-up cover renders under the production CSP; uploaded covers survive backup and restore |
| PNG downloads | ✅ | Real 1080 × 1350 PNG files from the demo and from a library recap |
| Automatic recaps | ✅ | 4.2 suite 62/62: periods, coverage notes, curation, six library slides, recalculate notice |
| Artwork equivalence | ✅ | Demo deck (8 slides) and full library deck (14 slides), each in all four styles: **pixel-identical** to the approved artifact, with identical markup |
| Mobile | ✅ | 390 px phone: no horizontal overflow on the start screen or in My Library; header matches the approved layout |
| No credentials or personal data | ✅ | Privacy check passes; a test commit shows `.env`, CSVs and backups ignored; all test data is fictional |
| Network failures | ✅ | Open Library down (503) and the browser offline both show a clear message and keep manual entry; a blocked policy falls back cleanly (4.1 scenario K) |

**Totals:** Phase 4.0 regression 57/57 · Phase 4.1 scenarios 79/79 · Phase 4.2 scenarios 62/62 · new deploy checks 37/37 · artwork comparison 22 decks × 4 styles, 0 differences.

## Limitations

1. **No live deployment yet.** I can't sign in to your GitHub or Vercel accounts, so the first real-world run is your deploy. The README's "After deploying" list takes about five minutes and covers the checks that matter most.
2. **Open Library against the deployed site is untested.** The API and cover hosts were confirmed live from a normal browser, and the app code and CSP were tested with recorded responses. The one remaining step is a search on the live site, item 3 in the README list.
3. **Your own Goodreads/StoryGraph export is still untested.** The CSV fixtures are representative, not real exports. This was already open after Phase 4.2.
4. **Libraries don't sync across devices or browsers,** by design. Moving a library means a backup file. Safari can clear site data from sites that haven't been visited for a while, so the backup advice matters most for iPhone users.
5. **Open Library is a free, volunteer-run service** with no uptime guarantee. When it's slow or down, the app says so and everything else keeps working.
6. **The build prints one expected notice** about `fonts.js` not being bundled. The fonts are served as-is on purpose. On first visit the font file is 1.1 MB (about 0.85 MB compressed).
7. **The social preview image depends on an absolute URL.** On Vercel it's filled in automatically. After you add a custom domain, redeploy once so the preview uses it.
