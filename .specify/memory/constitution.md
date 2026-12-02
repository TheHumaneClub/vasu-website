# Vasu Website Constitution

## 1. Purpose & Audience
- `vasu-website/` is the public marketing, editorial, and download site for **Vasu** (*Edit video like a document. Show Vasu. Repeat. Vasu learns. Vasu automates.*).
- Every page serves **two readers equally**: human visitors (on phone or desktop) and automated agents (search engines, LLM crawlers, and GEO indexers).
- **Never communicate how Vasu is built:** Never mention internal programming languages, frameworks, cloud vendors, AI model names, or database names (no Swift, Rust, Metal, UniFFI, Supabase, Gemini, Google STT, PostHog, AVFoundation, CoreText, Vite, or TypeScript) in public copy, metadata, or `llms.txt`.

## 2. Page Ownership & Voice
- **`/` (`index.html`) — Home:** Written for non-technical people who want to create dialogue-heavy videos (podcasts, interviews, tutorials, talks) quickly and calmly.
- **`/features` (`features.html`) — Features:** Written for non-technical creators; explains editing by reading, reversible cuts, English & Indic support, audio cleanup, and export in plain human language.
- **`/why-us` (`why-us.html`) — Why Us:** Written for experienced video editors; communicates pro-grade editing guarantees (non-destructive source media, reversible cut lists, preserved original timecodes, loudness/stem repair, multi-speaker accuracy, clean NLE handoff, and local-only video files).
- **`/manifesto` (`manifesto.html`) — Manifesto:** Written for non-technical people; states Vasu's humane beliefs — creator review always, learnable workflows, calm tools, and local ownership.
- **`/download` (`download.html`) — Download:** Clear Apple Silicon Mac download and system requirements.

## 3. Design Language & Accessibility
- **Same Design Language as Vasu:** Uses Vasu's exact light palette (`#F0ECE4` paper, `#FFFEFB` frosted sheet, `#1E1D1B` ink, `#625E58` muted, `#E3DED4` hairline, `#C03018` vermilion, `#38784C` wakatake green, `#1F5FBF` ruri blue) and IBM Plex Sans + IBM Plex Mono.
- **Living Ambient Light:** Outside the centered frosted reading sheet, a full-bleed canvas renders 1 of the 8 Indic sunlight/moonlight designs (randomly chosen once per browser session, updated by the visitor's local browser timezone and current time, respecting `prefers-reduced-motion`).
- **Mobile-First Responsive:** Every page MUST read comfortably on a 375px phone screen with zero horizontal overflow and `>= 44px` tap targets.
- **Keyboard-First on Desktop:** Consistent dark bottom keybar (`1` Home, `2` Features, `3` Why Us, `4` Manifesto, `D` Download, `L` Change light) works on every page without interfering with form inputs.

## 4. GEO, SEO & Agent Crawlability (Non-Negotiable)
- **Standalone Semantic HTML First:** Every `.html` page MUST contain its complete, human- and agent-readable semantic HTML (`<header>`, `<main>`, `<article>`, `<h1>`–`<h3>`, `<p>`, `<ul>`, `<dl>`) directly in the static HTML file — never an empty `<div id="app"></div>` shell requiring JavaScript to read content.
- **Structured Data:** Every page MUST embed valid JSON-LD (`SoftwareApplication`, `WebPage`, `FAQPage`, `Article`, or `BreadcrumbList`), canonical `<link>`, meta description, and Open Graph tags.
- **Agent Discovery Files:** Maintain `public/llms.txt`, `public/robots.txt`, and `public/sitemap.xml` in lockstep with every public page.

## 5. Engineering Hygiene
- **TypeScript + CSS Only:** Zero heavy runtime frameworks; reusable UI and ambient light logic live in small, typed TypeScript modules under `src/`.
- **500-Line Cap & Replace = Delete:** Keep files focused and delete replaced pages, components, and styles in the same commit.
- **Verification Gate:** `npm run build` (`tsc --noEmit && vite build`) MUST exit `0` with zero errors before every commit.

**Version**: 1.0.0 | **Ratified**: 2026-12-02
