# Stilldays — The Art of Time

> **The wallpaper is the canvas. The calendar is the art. Productivity lives quietly within it.**

Stilldays is an artistic, wallpaper-driven monthly calendar web application built with Next.js App Router, TypeScript, Tailwind CSS, Zustand, Dexie.js (IndexedDB), and an original **Adaptive Canvas Engine** powered by Web Workers and Canvas2D.

---

## Product Overview

Unlike conventional productivity SaaS dashboards, Stilldays treats every month as a collectible editorial poster:

- **Immersive Wallpaper Calendar (`/`)**: Edge-to-edge artwork with calendar typography integrated directly into the negative space of the composition—zero opaque cards, zero grid borders.
- **Adaptive Canvas Engine**: Analyzes the visible viewport crop of each wallpaper in a Web Worker using Median-Cut color quantization, OKLCH perceptual refinement, Sobel edge density, spatial saliency, placement scoring, feathered gradient diffusion, and WCAG AA contrast verification.
- **Four Cultural Launch Collections**:
  - **Indian Heritage** (12 seasonal scenes)
  - **American Heritage** (12 nostalgic Americana scenes)
  - **European Heritage** (12 regional European scenes)
  - **Chinese Heritage** (12 ink-and-architecture scenes)
- **Quiet Date-Specific Tasks**: Hidden until requested. Double-click (or double-tap / long-press / press `Enter` on) any date to open a contextual floating task popover or mobile bottom-sheet with subtasks, priority, due time, recurrence, search, and local IndexedDB persistence. Tasks remain intact across pack switches and year changes.
- **Year Gallery (`/gallery`)**: Annual exhibition of all twelve miniature calendar posters with year switcher and annual composite export.
- **Wallpaper Library (`/library`)**: Browse curated cultural collections, personal collections, drafts, recently used packs, search/sort, preview all 12 months, duplicate, and import/export `.zip` packs.
- **Pack Studio (`/studio`)**: Create and edit custom 12-month wallpaper collections with drag-and-drop uploads, explicit multi-file month assignment, drag-to-swap month slots, focal-point picking, adaptive composition previews, and ZIP archive import/export.
- **Wallpaper Studio Export**: Export high-resolution desktop (`1920×1080`, `2560×1440`, `3840×2160`), mobile (`1080×1920`, `1440×2560`), tablet, square, custom dimensions, or printable PDF calendars.
- **Local-First & Offline PWA**: Runs 100% offline with zero account required, storing packs, image blobs, thumbnails, analysis cache, tasks, and preferences in IndexedDB and a Service Worker shell cache.

---

## Technology Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript (`strict: true`)
- **Styling & Fonts**: Tailwind CSS, CSS custom properties (`--sd-*`), `next/font/google` (`Cormorant Garamond`, `Playfair Display`, `DM Serif Display`, `Libre Baskerville`, `Manrope`, `Inter`, `Space Grotesk`, `Noto Serif`)
- **State Management**: Zustand (`stores/`)
- **Persistence**: Dexie.js + IndexedDB + LocalStorage preference mirror
- **Image & Archive Processing**: Native Canvas2D / Web Workers, `jszip`
- **Holidays**: `date-holidays` (verified year-specific regional data) + personal custom dates
- **Optional Cloud**: `@supabase/supabase-js` (optional sync when configured)
- **Testing**: Vitest + Testing Library + `fake-indexeddb` + Playwright

---

## Installation & Development

```bash
cd stilldays
npm install
npm run dev
```

Open `http://localhost:3000`.

### Regenerating Built-in Editorial Artwork

The 48 built-in illustrations (and 4 pack covers) are generated as 1920×1080 WebP assets into `public/packs/` via:

```bash
npm run generate:art
```

### Replacing Default Artwork with Finished 4K Paintings

Default collections are clearly marked (`isEditorialPlaceholder: true` in `lib/default-packs.ts`) and use clean replaceable paths under `public/packs/`:

```text
public/packs/
├── indian/    (january.webp .. december.webp, cover.webp)
├── american/  (january.webp .. december.webp, cover.webp)
├── european/  (january.webp .. december.webp, cover.webp)
└── chinese/   (january.webp .. december.webp, cover.webp)
```

To replace any artwork, drop your 3840×2160 (16:9 landscape) `.webp` asset into the matching month slot and optionally tune `focalPointX` / `focalPointY` and `preferredLayout` in `lib/default-packs.ts`.

---

## Portable Wallpaper Pack Format (`.zip`)

Exported and imported packs follow a versioned manifest schema (`schemaVersion: 1`):

```text
my-calendar-pack/
├── manifest.json
├── cover.webp
└── wallpapers/
    ├── january.webp
    ├── february.webp
    ...
    └── december.webp
```

Pack imports validate safe archive paths (blocking `..` traversal), enforce per-entry (30 MB) and cumulative (120 MB) decompression limits, verify image dimensions, and never include personal tasks or account metadata.

---

## Adaptive Canvas Engine Architecture

Located in `engine/` and executed off-thread by `workers/wallpaper-analysis.worker.ts`:

1. **Viewport Crop Sampling (`spatial-analysis.ts`)**: Computes the exact visible `object-fit: cover` crop rectangle using the active viewport aspect ratio, focal point, and zoom.
2. **Color Extraction (`color-extraction.ts`, `color-space.ts`)**: Median-cut quantization ignoring transparent pixels, refined in OKLCH perceptual color space for dominant, secondary, accent, highlight, and shadow tones.
3. **Spatial Grid (`spatial-analysis.ts`)**: Divides the visible crop into a 12×8 grid, calculating luminance, luminance variance, Sobel edge density, color variance, saliency, and negative space availability.
4. **Placement Scoring (`composition-engine.ts`)**: Evaluates 10 layouts (`left`, `right`, `center`, `upper-left`, `upper-right`, `bottom-left`, `bottom-right`, `bottom-horizontal`, `split`, `compact-portrait`) via:
   `negativeSpace * 0.30 + contrast * 0.25 + composition * 0.20 + simplicity * 0.15 + responsive * 0.10 - subjectOverlapPenalty`.
5. **Diffusion & Contrast (`diffusion-engine.ts`, `contrast-analysis.ts`)**: Applies the minimal sampled directional/radial wash required to reach WCAG AA (>= 4.5:1) readability.
6. **Caching & Race Safety (`theme-cache.ts`, `wallpaper-store.ts`)**: Keyed by `contentHash:version:viewportCategory:focalX:focalY` with `AbortController` + request epoch tracking.

---

## Production Build & Deployment

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```

Deploy directly to Vercel or any Node/static-compatible Next.js host.

### Optional Cloud Configuration (Supabase)

Copy `.env.example` to `.env.local` and set:

```env
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
```

If left blank, Stilldays operates 100% locally without cloud dependencies.

---

## Testing

```bash
# Unit & integration tests (dates, Adaptive Canvas Engine, IndexedDB tasks & packs)
npm test

# End-to-end Playwright verification (desktop + mobile)
npm run test:e2e
```

---

## Known Limitations & Engineering Decisions

- **Built-in Artwork**: The 48 built-in scenes in `public/packs/` are original procedural Canvas2D editorial illustrations created locally as replaceable assets; swap in commissioned 4K paintings at any time via the same file paths.
- **Browser Storage**: Custom uploaded packs and tasks reside in browser IndexedDB (`stilldays-db`). Clearing browser site data removes local storage unless exported via Settings backup or Pack Studio ZIP export.
- **Cloud Sync Scope**: Cloud sync requires user-supplied Supabase project tables (`tasks`, `user_preferences`) with Row-Level Security enabled; local mode is always active by default.
