# CareerGap AI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the full-stack **CareerGap AI** web application in `d:\Đồ án chuyên ngành\CareerGap AI-V2.0` combining an ITviec-inspired IT job portal with an AI Career Gap Analysis & Learning Roadmap studio.

**Architecture:** Next.js App Router (TypeScript) monolith with Tailwind CSS, local SQLite via Prisma ORM, bilingual EN/VI dictionary support, Demo/Local session auth, and a Vercel AI SDK gap-analysis service with automatic Smart Mock Fallback when no LLM API key is configured.

**Tech Stack:** Next.js 15+, React 19, TypeScript, Tailwind CSS, Prisma + SQLite, Vercel AI SDK (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`), `lucide-react`, `vitest`.

**Spec:** `docs/superpowers/specs/2026-11-28-careergap-ai-design.md`

## Global Constraints
- All project files live inside `d:\Đồ án chuyên ngành\CareerGap AI-V2.0`.
- App must run out-of-the-box locally with `npm run dev` without requiring external cloud DBs or mandatory LLM API keys (Smart Mock Fallback must work seamlessly).
- Bilingual `EN | VI` toggle must work across core navigation and headings.
- SEO query formatting must handle `C#` -> `csharp`, preserve `.net` and `c++`, and normalize spaces/`/`/`|`/`%` to `-`.

## Review Focus
- Empty or malformed CV input on `/career-gap` must return a clear 400 validation message rather than crashing.
- Missing `GEMINI_API_KEY` / `OPENAI_API_KEY` must transparently fall back to Smart Mock Analysis (never 500).
- Searching special tech names (`C#`, `C++`, `.NET`, `Node.js`) must produce valid URL slugs and match seeded jobs.
- Unauthenticated users can browse jobs and run Career Gap Analysis; signing in via Demo Auth enables saving/viewing personal analysis history.
- `next build` and `vitest run` must both pass with zero TypeScript or runtime errors.

---

### Task 1: Scaffold Next.js Project, Tailwind, Vitest & Core Utilities
**Files:**
- Create: `package.json`, `tsconfig.json`, `next.config.ts`, `vitest.config.ts`, `src/app/layout.tsx`, `src/app/globals.css`
- Create: `src/lib/seo-query.ts`, `src/lib/i18n.ts`
- Test: `tests/seo-query.test.ts`

- [ ] **Step 1:** Initialize Next.js (TypeScript, Tailwind, App Router, `src/` directory) and install dependencies (`prisma`, `@prisma/client`, `lucide-react`, `ai`, `@ai-sdk/google`, `@ai-sdk/openai`, `zod`, `vitest`, `@vitejs/plugin-react`).
- [ ] **Step 2:** Write failing unit tests in `tests/seo-query.test.ts` for `formatSeoQuery` (`C#` -> `csharp`, `c++` preserved, `.net` preserved, `React / Next.js` -> `react---next.js-` or clean slug) and `buildJobSearchUrl`.
- [ ] **Step 3:** Run `npx vitest run tests/seo-query.test.ts` and confirm it fails.
- [ ] **Step 4:** Implement `src/lib/seo-query.ts` and `src/lib/i18n.ts` (EN/VI dictionary + cookie helper).
- [ ] **Step 5:** Run `npx vitest run tests/seo-query.test.ts` and verify PASS.

### Task 2: SQLite Database Schema (Prisma) & Seed Data
**Files:**
- Create: `prisma/schema.prisma`, `prisma/seed.ts`, `src/lib/db.ts`
- Test: `tests/db-seed.test.ts`

- [ ] **Step 1:** Define Prisma models in `prisma/schema.prisma`: `User`, `Company`, `Job`, `SkillTag`, `Article`, `CareerGapAnalysis`, `Feedback`.
- [ ] **Step 2:** Configure `src/lib/db.ts` singleton `PrismaClient` and `prisma/seed.ts` with realistic ITviec-style Vietnamese IT employers (e.g., MB Bank, NAVER Vietnam, Bosch, Momo, VNG), 12+ IT jobs across Ho Chi Minh / Ha Noi / Da Nang / Remote, 20+ popular skill tags, and 4 featured articles.
- [ ] **Step 3:** Run `npx prisma db push` and `npx prisma db seed` (or `npx tsx prisma/seed.ts`) to create and populate `prisma/dev.db`.
- [ ] **Step 4:** Write and run `tests/db-seed.test.ts` verifying seeded companies, jobs, and popular tags exist.

### Task 3: AI Career Gap Engine (Vercel AI SDK + Smart Mock Fallback)
**Files:**
- Create: `src/lib/gap-analyzer.ts`, `src/app/api/career-gap/analyze/route.ts`, `src/app/api/career-gap/history/route.ts`
- Test: `tests/gap-analyzer.test.ts`

- [ ] **Step 1:** Write failing tests in `tests/gap-analyzer.test.ts` covering:
  - Smart Mock Fallback when no API keys are set (returns deterministic `matchScore` 0–100, `matchedSkills`, `missingSkills`, `weakSkills`, `roadmap` milestones).
  - Input validation (empty skills + empty CV text returns structured validation error).
- [ ] **Step 2:** Run `npx vitest run tests/gap-analyzer.test.ts` and verify it fails.
- [ ] **Step 3:** Implement `src/lib/gap-analyzer.ts` using `zod` schema + Vercel AI SDK (`generateObject` with `@ai-sdk/google` or `@ai-sdk/openai` if env key exists, falling back cleanly to `analyzeGapMock`).
- [ ] **Step 4:** Implement `POST /api/career-gap/analyze` (extracts skills from CV text/input, compares against target Job or custom role, persists `CareerGapAnalysis` to SQLite) and `GET /api/career-gap/history`.
- [ ] **Step 5:** Run `npx vitest run tests/gap-analyzer.test.ts` and verify PASS.

### Task 4: Core Portal APIs (Tags Autocomplete, Jobs, Feedback, Demo Auth, Language)
**Files:**
- Create: `src/app/api/v1/tags/populars/route.ts`
- Create: `src/app/api/jobs/route.ts`
- Create: `src/app/api/feedback/route.ts`
- Create: `src/app/api/auth/demo/route.ts`
- Test: `tests/api-routes.test.ts`

- [ ] **Step 1:** Implement `GET /api/v1/tags/populars` returning `{ name, category }` items (`Skill and Title` / `Company`) matching ITviec's autocomplete contract.
- [ ] **Step 2:** Implement `GET /api/jobs` (filter by `q`, `city`, `skill`), `POST /api/feedback` (validates & saves `Feedback`), and `POST /api/auth/demo` / `DELETE /api/auth/demo` (cookie-based demo session).
- [ ] **Step 3:** Write and run `tests/api-routes.test.ts` verifying tag format, job filtering, and feedback validation.

### Task 5: Shared Layout, Navbar, Announcement Banner, Search & Feedback Modal
**Files:**
- Create: `src/components/AnnouncementBanner.tsx`
- Create: `src/components/Navbar.tsx`
- Create: `src/components/HeroSearch.tsx`
- Create: `src/components/FeedbackWidget.tsx`
- Create: `src/components/Footer.tsx`
- Create: `src/components/LanguageProvider.tsx`

- [ ] **Step 1:** Build `LanguageProvider.tsx` (`EN | VI` context backed by `vi_locale` cookie) and `AnnouncementBanner.tsx` (dismissible, `hide_announcement_banner` cookie).
- [ ] **Step 2:** Build `Navbar.tsx` (Dark Slate `#0F172A` header, IT Jobs, Career Gap AI, Top Companies, Blog, Demo Sign-In/User pill, `EN | VI` toggle, mobile drawer).
- [ ] **Step 3:** Build `HeroSearch.tsx` (City dropdown, Keyword autocomplete fetching `/api/v1/tags/populars`, Trending skill pills, SEO URL navigation).
- [ ] **Step 4:** Build `FeedbackWidget.tsx` (floating right-edge `Feedback` tab + Modal submitting to `POST /api/feedback`) and `Footer.tsx`.

### Task 6: Homepage (`/`), Jobs Pages (`/it-jobs`, `/it-jobs/[slug]`), Companies & Blog
**Files:**
- Modify: `src/app/page.tsx`
- Create: `src/app/it-jobs/page.tsx`, `src/app/it-jobs/[slug]/page.tsx`
- Create: `src/app/companies/page.tsx`, `src/app/blog/page.tsx`

- [ ] **Step 1:** Implement Homepage (`src/app/page.tsx`) with HeroSearch, Quick-Action Feature Bar, Top Employers grid, Featured Articles, and collapsible IT Expertise Summary categories.
- [ ] **Step 2:** Implement `/it-jobs` (search/city/skill filterable job board) and `/it-jobs/[slug]` (job detail + **"Analyze My Career Gap"** CTA button linking to `/career-gap?job=<slug>`).
- [ ] **Step 3:** Implement `/companies` and `/blog` pages backed by SQLite data.

### Task 7: AI Career Gap Studio (`/career-gap`) & End-to-End Verification
**Files:**
- Create: `src/app/career-gap/page.tsx`
- Create: `src/components/CareerGapStudio.tsx`

- [ ] **Step 1:** Build `CareerGapStudio.tsx`:
  - Left panel: CV file upload (`.txt`/`.md`/`.pdf` client-side text extraction or paste) + interactive skill tag selector + Target Job selector (pre-filled if `?job=<slug>` is present) or custom role input.
  - Right panel: Match Score ring/gauge, Matched Skills (Emerald) vs. Missing/Weak Skills (Amber/Rose), interactive Learning Roadmap timeline, and Analysis History drawer.
- [ ] **Step 2:** Run `npx tsc --noEmit`, `npx vitest run`, and `npm run build` in a single verification pass.
- [ ] **Step 3:** Start dev server briefly or verify key routes respond cleanly, then report final results.
