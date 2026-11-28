# CareerGap AI — Design Specification

**Date:** 2026-11-28  
**Project:** CareerGap AI (`d:\Đồ án chuyên ngành\CareerGap AI-V2.0`)  
**Inspiration:** ITviec (`https://itviec.com/`) — adapted from Ruby on Rails + Hotwire into a modern Next.js + AI Career Gap platform.

## 1. Product Vision & Scope
**CareerGap AI** combines an ITviec-style IT job portal experience with an **AI Career Gap Analysis** engine:
- Candidates can browse/search IT jobs, filter by city and skill tags, explore Top Employers, and view IT Expertise categories.
- Candidates can upload a CV (PDF or plain text) or select their current skills, pick a target IT job (or custom role), and receive:
  1. **Match Score (0–100%)**
  2. **Matched Skills vs. Missing/Weak Skills (Career Gap Matrix)**
  3. **Personalized Learning Roadmap** (ordered milestones, estimated effort, actionable resources)
  4. **Saved Analysis History** persisted in local SQLite.

## 2. Tech Stack & Architecture
- **Framework:** Next.js (App Router, TypeScript)
- **Styling & UI:** Tailwind CSS + shadcn/ui-style accessible primitives (`lucide-react` icons, `Lexend` Google Font)
- **Database:** Local SQLite via **Prisma ORM** (`prisma/dev.db`)
- **AI Engine:** **Vercel AI SDK** (`ai`, `@ai-sdk/google`, `@ai-sdk/openai`) with automatic **Smart Mock Fallback** when `GEMINI_API_KEY` and `OPENAI_API_KEY` are absent in `.env`.
- **Auth:** Lightweight Demo/Local Cookie Session Auth (sign-in/sign-up + 1-click Demo Candidate login) so all features work locally without external OAuth setup.
- **Internationalization:** Bilingual **EN | VI** toggle persisted via cookie/local state (`vi_locale`-style pattern).
- **Testing:** Vitest for unit/integration tests + `next build` / `tsc --noEmit` verification.

## 3. Visual Design & Layout Structure
- **Color Palette:** Dark Slate/Zinc Header (`#0F172A`), Indigo/Violet primary (`#4F46E5`), Emerald accent (`#10B981`), clean white cards on `#F8FAFC` background.
- **Typography:** `Lexend` (400, 500, 600, 700).
- **Pages & Sections (mapped from ITviec reverse-engineering):**
  1. **Homepage (`/`):**
     - Dismissible **Announcement Banner** (persisted via cookie `hide_announcement_banner`).
     - **Navbar:** Brand logo, `IT Jobs` (`/it-jobs`), `Career Gap AI` (`/career-gap`), `Top Companies` (`/companies`), `Blog` (`/blog`), Demo Sign In / User menu, `EN | VI` language toggle.
     - **Hero & Search Bar:** Dynamic job count headline, City selector (`All Cities`, `Ho Chi Minh`, `Ha Noi`, `Da Nang`, `Remote`), Keyword Autocomplete input (`/api/v1/tags/populars`), `Trending now` skill pills, SEO URL formatting (`C#` → `csharp`, `.net` preserved, `c++` preserved, special chars → `-`).
     - **Quick-Action Feature Bar:** `Analyze Career Gap`, `Upload CV`, `Top Employers`, `IT Salary & Trends`, `Blog`.
     - **Top Employers:** 4 featured employer cards with skill tags, city, and open job counts.
     - **Featured Articles:** Blog cards linking to `/blog`.
     - **IT Expertise Summary:** Collapsible category accordion (`Web Application Development`, `Data Science & AI`, `Cloud & DevOps`, `Cybersecurity`, etc.).
     - **Floating Feedback Tab + Modal** (`POST /api/feedback`) and **Footer**.
  2. **Jobs Directory & Detail (`/it-jobs`, `/it-jobs/[slug]`):**
     - Filter by keyword, skill, city; job cards with salary range, skills, company info.
     - Job detail page with full description, requirements, and **"Analyze My Career Gap for This Job"** CTA linking directly to `/career-gap?job=<slug>`.
  3. **AI Career Gap Studio (`/career-gap`):**
     - Input: Upload CV (`.txt`/`.pdf` text extraction) or enter/toggle skills + select target Job (or custom role).
     - Output: Match % gauge, Matched vs. Missing/Weak skills breakdown, step-by-step Learning Roadmap, and saved history list.
  4. **Companies & Blog (`/companies`, `/blog`):**
     - Clean directory pages backed by SQLite seed data.
