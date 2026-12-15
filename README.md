# Bookmarked.

**Your reading life, recapped.** A local-first reading library and recap studio: keep your books, import your Goodreads or StoryGraph history, and turn any month, quarter, year or custom range into a 1080 × 1350 carousel in four art directions.

This is the **public beta** (Phase 4.3). It is the approved Phase 4.2.1 application, packaged to run as a standalone website on Vercel. Nothing about the design, artwork or features has changed.

---

## How it works

| | |
|---|---|
| **Framework** | None. A single-page HTML/CSS/JavaScript app with no runtime dependencies. |
| **Build tool** | [Vite](https://vite.dev) 8. It assembles the page from `src/parts/` and copies `public/` into `dist/`. |
| **Server** | None. The output is static files. |
| **Data storage** | The visitor's own browser (IndexedDB, with localStorage as a fallback). No accounts, no database, no sync. |
| **External services** | [Open Library](https://openlibrary.org) for book search, metadata and covers. Free, public, no API key. Called straight from the visitor's browser. |
| **Environment variables** | None required. See [Environment variables](#environment-variables). |

### Where the data lives

Every reading record stays in the browser where it was entered. Nothing is uploaded, and libraries don't sync between devices or browsers. Clearing the site's data in the browser erases them. The app says this in its footer and in My Library, and the **Back up library** / **Restore backup** buttons move a library between browsers as a JSON file. The only data that leaves the browser is a book title, author or ISBN sent to Open Library when someone searches or asks for missing details.

A new visitor starts with an empty library. The demo (Alex Morgan's 2026, a fictional reader) and the demo shelf are built into the code and are never saved into anyone's personal library.

---

## Project structure

```
bookmarked/
├── index.html              Placeholder. The real page is assembled from src/parts/ (see below).
├── src/parts/              The application, in build order:
│   ├── 1-head.html         Page head, site identity tags, all styles, all markup
│   ├── 2-data.js …         One script, split into parts (data, storytelling engine, four art
│   └── 9-tail.html           directions, slides, studio, library, imports, recap engine)
├── public/                 Copied as-is into dist/
│   ├── fonts.js            Self-hosted artwork fonts (SIL Open Font License), used on screen and in PNG export
│   ├── favicon.svg, favicon-32.png, apple-touch-icon.png, icon-192.png, icon-512.png
│   ├── og-image.png        Social sharing image (1200 × 630)
│   ├── site.webmanifest, robots.txt
├── scripts/check-privacy.mjs   Blocks personal data, .env files and secrets from being committed
├── tests/
│   ├── deploy-check.mjs    Production checks (37) against dist/ with the real Vercel headers
│   ├── serve.mjs           Serves dist/ with the headers from vercel.json
│   └── fixtures/           Fictional test data and recorded Open Library responses
├── DEPLOYMENT-REPORT.md     Phase 4.3 verification report
├── vite.config.js          Assembles src/parts/ in order; fills in the social sharing URL
├── vercel.json             Build settings and security headers (Content-Security-Policy etc.)
├── package.json, package-lock.json, .nvmrc, .gitignore, .env.example
```

**Why the parts?** The app's script is one block split across files: `2-data.js` opens it and `9-tail.html` closes it, and `8-library.js` opens an inner block that `8d-recap-ui.js` closes. The parts are not separate modules, so they must stay in the order listed in `vite.config.js`. Edit the files in `src/parts/`, never `dist/index.html` or the root `index.html`.

---

## Run it locally

You need **Node.js 20.19 or later** (22 recommended; `.nvmrc` pins 22) and npm.

```bash
cd bookmarked
npm ci                 # installs Vite (and playwright-core, used only by the checks)
npm run dev            # http://localhost:5173 — reloads when you save a file in src/parts/
```

To try the production build exactly as Vercel will serve it:

```bash
npm run build          # writes dist/
npm run preview        # http://localhost:4173
```

The build prints one notice, `<script src="fonts.js"> … can't be bundled without type="module"`. That is expected: the font file is deliberately served as-is so the PNG export can embed the same fonts.

### Checks before you deploy

```bash
npm run check:privacy  # fails if personal exports, backups, .env files or keys are in the folder
npm run build
npm run test:deploy    # 37 production checks in headless Chrome (needs Google Chrome installed;
                       # set CHROME_PATH=/path/to/chrome if it isn't found)
npm run test:phone     # 17 checks of Save to Photos on a simulated phone (share sheet stubbed)
```

---

## Put it on GitHub

1. Sign in at [github.com](https://github.com) and click **New repository** (top right **+** › *New repository*).
2. **Repository name:** `bookmarked`. Choose **Private** (recommended during beta) or Public. **Leave every "Initialize this repository with…" box unticked** (no README, no .gitignore, no licence). Click **Create repository**.
3. On your computer, in Terminal, from inside the unzipped `bookmarked` folder:

   ```bash
   npm run check:privacy
   git init -b main
   git add .
   git status             # confirm: no node_modules/, dist/, .env, *.csv or backup files listed
   git commit -m "Bookmarked. Phase 4.3 beta"
   git remote add origin https://github.com/YOUR-USERNAME/bookmarked.git
   git push -u origin main
   ```

   Replace `YOUR-USERNAME` with your GitHub username. If Git asks you to sign in, use the GitHub prompt or a personal access token, not your password.

From then on, every `git push` to `main` redeploys the live site, and every push to another branch gets its own preview address.

**Never commit** your own Goodreads/StoryGraph exports, Bookmarked. backups or downloaded slides. `.gitignore` already excludes `*.csv`, `bookmarked-*.json`, `bookmarked-*.png`, `*backup*.json` and `.env` files, and `npm run check:privacy` catches anything that slips past it. Keep personal files outside the project folder.

---

## Deploy on Vercel

1. Go to [vercel.com](https://vercel.com) and sign up or log in **with GitHub**.
2. Click **Add New… › Project**. Under *Import Git Repository*, find `bookmarked` and click **Import**. (If it isn't listed, click **Adjust GitHub App Permissions** and give Vercel access to the repository.)
3. On the *Configure Project* screen, check these values. `vercel.json` sets them, so they should already be filled in:

   | Setting | Value |
   |---|---|
   | Framework Preset | **Vite** |
   | Root Directory | `./` (the folder that contains `package.json`) |
   | Install Command | `npm ci` |
   | Build Command | `npm run build` |
   | Output Directory | `dist` |
   | Node.js version | 20.x or 22.x (Project › Settings › Build and Deployment) |
   | Environment Variables | **none** |

4. Click **Deploy**. The build takes under a minute. Vercel then shows the live address, such as `https://bookmarked-xxxx.vercel.app`.
5. Open it and run through [After deploying](#after-deploying).

**Custom domain (optional):** Project › Settings › **Domains** › add your domain and follow Vercel's DNS instructions. Then redeploy once (Deployments › ⋯ › Redeploy) so the social sharing tags pick up the new address.

**Command-line alternative:** `npm i -g vercel`, then `vercel` (preview) and `vercel --prod` (production) from the project folder.

### Build settings at a glance

- **Build command:** `npm run build`
- **Output directory:** `dist`
- **Install command:** `npm ci`
- **Node.js:** 20.19+ (22 recommended)

---

## Environment variables

**None are required.** The app has no server, no API keys, no database and no accounts.

| Variable | Required | Purpose |
|---|---|---|
| `SITE_URL` | No | Public address used in the social sharing tags (`og:url`, `og:image`), e.g. `https://bookmarked.example.com`. On Vercel it's filled in automatically from Vercel's own `VERCEL_PROJECT_PRODUCTION_URL`, so set it only for another host, or to use a custom domain before Vercel knows about it. |

See `.env.example`. Never put secrets in a `VITE_`-prefixed variable: anything the browser can see is public.

---

## Security headers

`vercel.json` sends a Content-Security-Policy that lets the page talk only to itself and to Open Library (`openlibrary.org`, `covers.openlibrary.org`, and `archive.org`, where cover images are actually served from), plus `nosniff`, `no-referrer`, frame blocking and a restrictive Permissions-Policy. `'unsafe-inline'` is needed for scripts and styles because the approved app is a single inline page. If you ever add another external service, add its address to `connect-src` (and `img-src` for images), or the browser will block it and the app will say online lookup isn't available.

---

## After deploying

Check these once on the live site, ideally on a computer and a phone:

1. The tab reads **Bookmarked. — Your reading life, recapped.** with the bookmark icon.
2. **Explore the demo** shows Alex Morgan's recap in all four styles; **Download PNG** saves a 1080 × 1350 image on a computer. On a phone or tablet the button reads **Save to Photos**: it prepares every slide and opens the share sheet, where **Save N Images** puts the carousel in Photos (a normal download on iPhone lands in Files, which Instagram can't pick from). Where sharing isn't available, the same panel shows each full-size slide to press and hold.
3. **My Library › Add book**, search *Project Hail Mary*: results and a cover appear (this is the first check that couldn't run inside the claude.ai viewer).
4. **Import history** with your Goodreads or StoryGraph CSV, then **Find missing details**.
5. Reload the page: the library is still there. **Back up library** downloads a `.json` file.
6. **Create Recap › Use my library** builds a recap; download a slide.
7. Paste the address into a message or social post and confirm the preview card shows the Bookmarked. image.

---

## Updating the app

Edit files in `src/parts/` (or `public/`), run `npm run dev` to check, then `npm run check:privacy && npm run build && npm run test:deploy && npm run test:phone`, commit and push. Vercel redeploys automatically. To roll back, open the project in Vercel › **Deployments**, pick an earlier one and choose **Promote to Production**.

---

## Credits

Book data and covers: [Open Library](https://openlibrary.org) (Internet Archive). Fonts: Anton, Archivo, Caveat, Courier Prime, Familjen Grotesk, Hanken Grotesk, IBM Plex Mono, Instrument Sans, Instrument Serif and Libre Caslon Text, from Google Fonts under the SIL Open Font License, self-hosted in `public/fonts.js`.
