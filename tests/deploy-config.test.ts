import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const rootDir = process.cwd();

function readProjectFile(relativePath: string): string {
  return readFileSync(path.join(rootDir, relativePath), "utf8");
}

describe("Deployment configurations and runbook", () => {
  it("vercel.json is valid JSON with Next.js build settings and /api/health no-store header", () => {
    const raw = readProjectFile("vercel.json");
    const config = JSON.parse(raw) as {
      framework?: string;
      installCommand?: string;
      buildCommand?: string;
      headers?: Array<{
        source?: string;
        headers?: Array<{ key?: string; value?: string }>;
      }>;
    };

    expect(config.framework).toBe("nextjs");
    expect(config.installCommand).toBe("npm ci");
    expect(config.buildCommand).toBe("prisma generate && next build");

    const healthHeaderRule = config.headers?.find((rule) => rule.source === "/api/health");
    expect(healthHeaderRule).toBeDefined();

    const cacheControl = healthHeaderRule?.headers?.find(
      (header) => header.key === "Cache-Control",
    );
    expect(cacheControl?.value).toContain("no-store");
  });

  it("render.yaml defines the web service, Singapore region, health check, and unsynced DB secrets", () => {
    const raw = readProjectFile("render.yaml");

    expect(raw).toMatch(/type:\s*web/);
    expect(raw).toMatch(/runtime:\s*node/);
    expect(raw).toMatch(/region:\s*singapore/);
    expect(raw).toMatch(/healthCheckPath:\s*\/api\/health/);
    expect(raw).toMatch(/buildCommand:\s*npm ci --include=dev.*prisma generate/);
    expect(raw).toMatch(/startCommand:\s*npm run start/);
    expect(raw).toMatch(/key:\s*DATABASE_URL\r?\n\s+sync:\s*false/);
    expect(raw).toMatch(/key:\s*DIRECT_URL\r?\n\s+sync:\s*false/);
    expect(raw).toMatch(/key:\s*SESSION_SECRET\r?\n\s+sync:\s*false/);
    expect(raw).toMatch(/key:\s*DEEPSEEK_API_KEY\r?\n\s+sync:\s*false/);
  });

  it("package.json defines postinstall and db:migrate:deploy scripts", () => {
    const raw = readProjectFile("package.json");
    const pkg = JSON.parse(raw) as {
      scripts?: Record<string, string>;
    };

    expect(pkg.scripts?.postinstall).toBe("prisma generate");
    expect(pkg.scripts?.["db:migrate:deploy"]).toBe("prisma migrate deploy");
  });

  it("docs/DEPLOY.md exists and documents Neon, Vercel, Render, and /api/health", () => {
    const docPath = path.join(rootDir, "docs", "DEPLOY.md");
    expect(existsSync(docPath)).toBe(true);

    const content = readProjectFile("docs/DEPLOY.md");
    expect(content).toContain("Neon");
    expect(content).toContain("Vercel");
    expect(content).toContain("Render");
    expect(content).toContain("/api/health");
    expect(content).toContain("SESSION_SECRET");
  });
});
