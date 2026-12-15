// Bookmarked. — Vite configuration
//
// The application is a single-page, framework-free HTML app. Its source lives in ordered parts under
// src/parts/ (markup + styles first, then one script block split across files). The parts are not
// standalone modules: 2-data.js opens a block that 9-tail.html closes, and 8-library.js opens an inner
// block that 8d-recap-ui.js closes. The plugin below concatenates them in the approved order to produce
// index.html, exactly as the Phase 4.2 build.sh did, so the deployed app is byte-for-byte the same
// application code that was approved in the artifact.
//
// It also fills in the site identity tokens (%SITE_URL%, %BUILD_DATE%) used by the social sharing tags.
import { defineConfig } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const PARTS = [
  '1-head.html',      // document head, styles, app markup
  '2-data.js',        // opens <script>{ ... raw input, validation, recap record
  '2b-story.js',      // storytelling engine
  '2c-story42.js',    // Phase 4.2 insights, personalities, awards
  '3-remix.js',       // art direction: Remix
  '4-literary.js',    // art direction: Literary
  '5-library.js',     // art direction: Library Club (artwork, not the reading library)
  '6-numbers.js',     // art direction: By the Numbers
  '6b-slides.js',     // slide registry
  '6c-slides42.js',   // library-powered slides in all four identities
  '7-app.js',         // studio UI, PNG export, drafts and backups
  '8-library.js',     // My Library (opens inner block)
  '8b-import.js',     // CSV imports, Open Library search and enrichment
  '8c-recap.js',      // library analytics
  '8d-recap-ui.js',   // automatic recap state and panel (closes inner block)
  '9-tail.html',      // closes the script and document
];
const PARTS_DIR = resolve(import.meta.dirname, 'src/parts');

function siteUrl() {
  const explicit = process.env.SITE_URL || process.env.VITE_SITE_URL;
  if (explicit) return explicit.replace(/\/+$/, '');
  // Vercel sets this automatically at build time (no configuration needed).
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return '';
}

function assemble() {
  const html = PARTS.map(f => readFileSync(resolve(PARTS_DIR, f), 'utf8')).join('');
  return html.replaceAll('%SITE_URL%', siteUrl());
}

function bookmarkedAssemble() {
  return {
    name: 'bookmarked-assemble',
    transformIndexHtml: { order: 'pre', handler: () => assemble() },
    configureServer(server) {
      server.watcher.add(PARTS_DIR);
      server.watcher.on('change', file => {
        if (file.startsWith(PARTS_DIR)) server.ws.send({ type: 'full-reload' });
      });
    },
  };
}

export default defineConfig({
  plugins: [bookmarkedAssemble()],
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    // The app script is inline and classic (not a module), so there is nothing to bundle or split.
    // Keep the output as close to the approved artifact as possible.
    minify: false,
    cssMinify: false,
    assetsInlineLimit: 0,
    reportCompressedSize: false,
  },
  server: { port: 5173 },
  preview: { port: 4173 },
});
