# Neon PostgreSQL + Vercel & Render Deployment Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Migrate CareerGap AI's database layer from local SQLite (`file:./dev.db`) to **Neon PostgreSQL**, add a production `/api/health` endpoint and Vercel function timeout configuration, and create ready-to-deploy **Vercel** and **Render** configurations with a step-by-step deployment runbook.

**Architecture:** Keep the existing Next.js 15 App Router monolith and Prisma 6 ORM models unchanged in shape (JSON-encoded array/object string columns remain compatible with PostgreSQL `TEXT`), while switching `datasource db` to `postgresql` with Neon's pooled `DATABASE_URL` and direct `DIRECT_URL`. Add `GET /api/health` (`force-dynamic`, `Cache-Control: no-store`) for Vercel/Render health monitoring and `maxDuration = 60` on `/api/career-gap/analyze` for LLM calls.

**Tech Stack:** Prisma 6 (`postgresql`), Neon Serverless Postgres, Next.js 15 App Router, Vercel (`vercel.json`), Render (`render.yaml`), Vitest.

**Spec / Prerequisite:** User-approved scope (Items 1 + 2 from deployment readiness review; Items 3–6 deferred).

## Global Constraints
- All project files live inside `d:\Đồ án chuyên ngành\CareerGap AI-V2.0`.
- Do NOT commit `.env` or any real Neon/Gemini/OpenAI credentials to Git.
- Existing 7 Vitest suites (67 tests), `tsc --noEmit`, and `npm run build` must remain green.
- `GET /api/health` must never leak raw `DATABASE_URL` credentials or stack traces in HTTP 503 error responses.
- Smart Mock Fallback in `src/lib/gap-analyzer.ts` must continue working when `GEMINI_API_KEY` and `OPENAI_API_KEY` are unset.

## Review Focus
- **Missing/unreachable Neon DB on `/api/health`:** Must return HTTP `503` with `{ status: "degraded", database: { connected: false, error: "..." } }` and `Cache-Control: no-store` without exposing connection strings.
- **Prisma Client generation on Vercel & Render (`npm ci`):** Without `"postinstall": "prisma generate"` and `"build": "prisma generate && next build"`, Vercel/Render cached builds fail with `@prisma/client did not initialize yet`.
- **Serverless LLM timeout on Vercel:** `/api/career-gap/analyze` defaults to 10s on Hobby/Serverless unless `export const maxDuration = 60;` is exported.
- **Local Vitest DB integration tests after switching to `postgresql`:** Once `prisma/schema.prisma` targets `postgresql`, DB-backed tests (`db-seed.test.ts`, `api-routes.test.ts`, `gap-analyzer.test.ts`, `job-filters-and-pages.test.ts`, `career-gap-e2e.test.ts`) require a valid Neon `DATABASE_URL` + `DIRECT_URL` in `.env` and `npx prisma db push && npm run db:seed` before running.
- **`parseJson<T>` null literal edge case (`src/lib/db.ts`):** `JSON.parse("null")` must return `fallback` instead of `null`.

---

### Task 1: Migrate Prisma Schema & Scripts from SQLite to Neon PostgreSQL

**Files:**
- Modify: `prisma/schema.prisma:1-9`
- Modify: `package.json:5-16`
- Modify: `.env.example:1-7`
- Modify: `src/lib/db.ts:14-24`
- Test: `tests/db-seed.test.ts` (existing suite + `JSON.parse("null")` case)

**Interfaces:**
- Consumes: `src/lib/db.ts` (`prisma`, `parseJson`, `parseJsonArray`), `prisma/seed.ts`.
- Produces: PostgreSQL-compatible `prisma/schema.prisma` (`DATABASE_URL` + `DIRECT_URL`), `"postinstall": "prisma generate"`, `"db:migrate:deploy": "prisma migrate deploy"`, and hardened `parseJson<T>`.

- [ ] **Step 1: Add failing test for `parseJson('null', fallback)` in `tests/db-seed.test.ts`**

Add to `describe("JSON helpers in @/lib/db")` in `tests/db-seed.test.ts`:
```ts
expect(parseJson<string[]>("null", ["fallback"])).toEqual(["fallback"]);
```

- [ ] **Step 2: Run focused test to verify RED**

Run: `npx vitest run tests/db-seed.test.ts -t "parses generic JSON values"`
Expected: FAIL (`expected null to deeply equal [ 'fallback' ]`).

- [ ] **Step 3: Harden `parseJson<T>` in `src/lib/db.ts`**

```ts
export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) {
    return fallback;
  }

  try {
    const parsed = JSON.parse(raw) as T | null;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}
```

- [ ] **Step 4: Update `prisma/schema.prisma` datasource to Neon PostgreSQL**

Replace lines 5–8:
```prisma
datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DIRECT_URL")
}
```

- [ ] **Step 5: Update `package.json` scripts and `.env.example`**

In `package.json` `"scripts"`:
```json
"build": "prisma generate && next build",
"postinstall": "prisma generate",
"db:push": "prisma db push",
"db:migrate:deploy": "prisma migrate deploy",
"db:seed": "tsx prisma/seed.ts"
```

In `.env.example`:
```env
# Neon PostgreSQL (https://neon.tech)
# Pooled connection string (used at runtime by Next.js / Vercel / Render)
DATABASE_URL="postgresql://USER:PASSWORD@EP-POOLER.REGION.aws.neon.tech/neondb?sslmode=require"
# Direct non-pooled connection string (used by Prisma CLI migrations & db push)
DIRECT_URL="postgresql://USER:PASSWORD@EP-DIRECT.REGION.aws.neon.tech/neondb?sslmode=require"

# Optional LLM API keys for Vercel AI SDK Career Gap Analyzer
# When both are empty, CareerGap AI automatically uses Smart Mock Fallback.
GEMINI_API_KEY=""
OPENAI_API_KEY=""
```

- [ ] **Step 6: Validate schema, generate Prisma client, push & seed Neon DB, and verify tests**

*(Prerequisite: `.env` must contain valid Neon `DATABASE_URL` and `DIRECT_URL`.)*
Run:
```powershell
npx prisma validate && npx prisma generate && npx prisma db push && npm run db:seed && npx vitest run tests/db-seed.test.ts
```
Expected: Schema valid, Prisma client generated, tables pushed to Neon, seed completed idempotently, and all `tests/db-seed.test.ts` assertions PASS.

- [ ] **Step 7: Commit Task 1**

```powershell
git add prisma/schema.prisma package.json .env.example src/lib/db.ts tests/db-seed.test.ts
git commit -m "chore(db): migrate Prisma schema and scripts to Neon PostgreSQL"
```

---

### Task 2: Add Production Health Check (`GET /api/health`) & Vercel AI Timeout (`maxDuration`)

**Files:**
- Create: `src/app/api/health/route.ts`
- Modify: `src/app/api/career-gap/analyze/route.ts:1-28`
- Create: `tests/health-route.test.ts`

**Interfaces:**
- Consumes: `prisma` from `@/lib/db`.
- Produces: `GET /api/health` returning `{ status: "ok" | "degraded", database: { connected: boolean, latencyMs: number, error?: string }, ai: { activeProvider: "gemini" | "openai" | "mock" }, runtime: { nodeEnv: string, region: string }, timestamp: string }` with `Cache-Control: no-store`.

- [ ] **Step 1: Write failing tests in `tests/health-route.test.ts`**

Test:
1. When `prisma.$queryRaw` succeeds, `GET()` returns status `200`, `Cache-Control: no-store`, `status: "ok"`, `database.connected: true`, `database.latencyMs >= 0`, and `ai.activeProvider` in `["gemini", "openai", "mock"]`.
2. When `prisma.$queryRaw` rejects with `new Error("Connection refused postgres://secret:pass@host/db")`, `GET()` returns status `503`, `status: "degraded"`, `database.connected: false`, and sanitized `database.error` without leaking `"secret:pass"` or `"postgres://"`.

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/health-route.test.ts`
Expected: FAIL (`Cannot find module '@/app/api/health/route'`).

- [ ] **Step 3: Implement `src/app/api/health/route.ts` and add `maxDuration = 60` to `/api/career-gap/analyze`**

In `src/app/api/health/route.ts`:
- Export `const dynamic = "force-dynamic";`
- Execute `await prisma.$queryRaw\`SELECT 1\`` and measure `latencyMs`.
- Determine `activeProvider`: `"gemini"` if `GEMINI_API_KEY?.trim()`, else `"openai"` if `OPENAI_API_KEY?.trim()`, else `"mock"`.
- On DB error, return HTTP `503` with sanitized error string (strip any `postgres(ql)?://...` URI if present) and `headers: { "Cache-Control": "no-store" }`.
- On success, return HTTP `200` with `headers: { "Cache-Control": "no-store" }`.

In `src/app/api/career-gap/analyze/route.ts`:
- Add `export const maxDuration = 60;` near the top of the file.

- [ ] **Step 4: Run tests & typecheck**

Run: `npx vitest run tests/health-route.test.ts && npx tsc --noEmit`
Expected: PASS (0 errors).

- [ ] **Step 5: Commit Task 2**

```powershell
git add src/app/api/health/route.ts src/app/api/career-gap/analyze/route.ts tests/health-route.test.ts
git commit -m "feat(ops): add /api/health endpoint and Vercel maxDuration for AI analyzer"
```

---

### Task 3: Add Vercel & Render Deployment Configurations + Deployment Runbook

**Files:**
- Create: `vercel.json`
- Create: `render.yaml`
- Create: `docs/DEPLOY.md`
- Create: `tests/deploy-config.test.ts`

- [ ] **Step 1: Write failing validation tests in `tests/deploy-config.test.ts`**

Verify:
1. `vercel.json` parses as valid JSON, sets `"framework": "nextjs"`, `"buildCommand": "prisma generate && next build"`, and sets `Cache-Control: no-store` header for `/api/health`.
2. `render.yaml` contains `type: web`, `runtime: node`, `healthCheckPath: /api/health`, `buildCommand` with `prisma generate`, `startCommand: npm run start`, and `DATABASE_URL` / `DIRECT_URL` `sync: false` entries.
3. `package.json` includes `scripts.postinstall === "prisma generate"` and `scripts["db:migrate:deploy"] === "prisma migrate deploy"`.

- [ ] **Step 2: Run test to verify RED**

Run: `npx vitest run tests/deploy-config.test.ts`
Expected: FAIL (`ENOENT: no such file or directory ... vercel.json`).

- [ ] **Step 3: Create `vercel.json`, `render.yaml`, and `docs/DEPLOY.md`**

`vercel.json`:
```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "framework": "nextjs",
  "installCommand": "npm ci",
  "buildCommand": "prisma generate && next build",
  "headers": [
    {
      "source": "/api/health",
      "headers": [
        {
          "key": "Cache-Control",
          "value": "no-store, max-age=0"
        }
      ]
    }
  ]
}
```

`render.yaml`:
```yaml
services:
  - type: web
    name: careergap-ai
    runtime: node
    plan: free
    region: singapore
    buildCommand: npm ci && npx prisma generate && npm run build
    startCommand: npm run start
    healthCheckPath: /api/health
    envVars:
      - key: NODE_ENV
        value: production
      - key: DATABASE_URL
        sync: false
      - key: DIRECT_URL
        sync: false
      - key: GEMINI_API_KEY
        sync: false
      - key: OPENAI_API_KEY
        sync: false
```

`docs/DEPLOY.md`:
- Concise Vietnamese runbook covering:
  1. **Neon Setup:** Create project on `neon.tech` (Singapore region), copy Pooled `DATABASE_URL` + Direct `DIRECT_URL`, push schema (`npx prisma db push`) and seed (`npm run db:seed`).
  2. **Vercel Deploy:** Import GitHub repo, add `DATABASE_URL`, `DIRECT_URL`, and optional `GEMINI_API_KEY` / `OPENAI_API_KEY`, deploy, and verify `/api/health`.
  3. **Render Deploy (Blueprint):** New Blueprint Instance → select repo (`render.yaml` auto-detected) → fill secret env vars (`DATABASE_URL`, `DIRECT_URL`, optional AI keys) → verify `/api/health`.

- [ ] **Step 4: Run config tests**

Run: `npx vitest run tests/deploy-config.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit Task 3**

```powershell
git add vercel.json render.yaml docs/DEPLOY.md tests/deploy-config.test.ts
git commit -m "chore(deploy): add Vercel, Render configurations and deployment runbook"
```

---

### Task 4: Full Verification Gate (Pre-Deploy Checklist)

- [ ] **Step 1: Run complete verification suite against Neon PostgreSQL**

Run:
```powershell
npx prisma validate && npx tsc --noEmit && npx vitest run && npm run build
```
Expected:
- `prisma validate`: valid PostgreSQL schema
- `tsc --noEmit`: 0 TypeScript errors
- `vitest run`: all test files passing
- `npm run build`: clean production build with `/api/health` and all 6 page routes + 6 API routes compiled.
