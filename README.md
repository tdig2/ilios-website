# ilios-website

Static website for Ilios, LLC. Astro + TypeScript, no JavaScript in the rendered output, hand-written CSS.

## Run locally

```bash
npm install
npm run dev
```

Opens at `http://localhost:4321`.

## Build

```bash
npm run build      # outputs to dist/
npm run preview    # serves dist/ at localhost:4321
```

## Structure

- `src/pages/` — routes. `index.astro` is `/`, `about.astro` is `/about/`, etc.
- `src/pages/essays/next-great-building-company.md` — Essay #1, rendered via `EssayLayout`.
- `src/layouts/BaseLayout.astro` — site shell, nav, footer, JSON-LD Organization, meta tags.
- `src/layouts/EssayLayout.astro` — essay shell, adds JSON-LD Article.
- `src/styles/global.css` — the single stylesheet.
- `public/llms.txt` — served at `/llms.txt`, summary for LLM crawlers.
- `public/robots.txt` — explicit allow for reputable and AI crawlers.

## Deploy

Cloudflare Pages, linked to `github.com/tdig2/ilios-website`. Build command `npm run build`, output `dist`.
