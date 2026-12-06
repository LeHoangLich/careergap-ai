import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  createSessionToken,
  hashPassword,
  hashPasswordAsync,
  verifyPassword,
  verifyPasswordAsync,
} from "@/lib/auth";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import {
  cleanupExpiredRateLimits,
  consumeFeedbackRateLimit,
  hashIp,
} from "@/lib/rate-limit";
import { GET as companiesGet } from "@/app/api/companies/route";
import { GET as popularTagsGet } from "@/app/api/v1/tags/populars/route";
import { GET as adminUsersGet } from "@/app/api/admin/users/route";
import { GET as adminJobsGet } from "@/app/api/admin/jobs/route";
import { GET as adminReportsGet } from "@/app/api/admin/reports/route";

const TEST_DOMAIN = "@phase4-perf.careergapai.local";
const createdUserIds: string[] = [];
const createdCompanyIds: string[] = [];
const createdRateKeys: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

afterAll(async () => {
  try {
    if (createdCompanyIds.length > 0) {
      await prisma.company.deleteMany({
        where: { id: { in: createdCompanyIds } },
      });
    }
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({
        where: { id: { in: createdUserIds } },
      });
    }
    if (createdRateKeys.length > 0) {
      await prisma.apiRateLimit.deleteMany({
        where: { key: { in: createdRateKeys } },
      });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("Phase 4 Performance, Concurrency, DB & Architecture", () => {
  it("PERF-01: async scrypt password helpers interoperate with sync helpers", async () => {
    const syncHash = hashPassword("StrongPass123!");
    const asyncHash = await hashPasswordAsync("StrongPass123!");

    expect(await verifyPasswordAsync("StrongPass123!", syncHash)).toBe(true);
    expect(verifyPassword("StrongPass123!", asyncHash)).toBe(true);
    expect(await verifyPasswordAsync("WrongPass!", asyncHash)).toBe(false);
  });

  it("PERF-01: serializable rate limit prevents parallel burst bypass and cleans expired windows", async () => {
    const prevLimit = process.env.RATE_LIMIT_FEEDBACK_DAILY;
    process.env.RATE_LIMIT_FEEDBACK_DAILY = "2";
    const ip = `203.0.113.${Math.floor(Math.random() * 100) + 120}`;
    createdRateKeys.push(`feedback:ip:${hashIp(ip)}`);

    try {
      const results = await Promise.all([
        consumeFeedbackRateLimit({ ip }),
        consumeFeedbackRateLimit({ ip }),
        consumeFeedbackRateLimit({ ip }),
        consumeFeedbackRateLimit({ ip }),
      ]);

      const allowedCount = results.filter((r) => r.allowed).length;
      const blockedCount = results.filter((r) => !r.allowed).length;
      expect(allowedCount).toBe(2);
      expect(blockedCount).toBe(2);

      // Expired rate limit cleanup
      const oldKey = `cleanup-test:${Date.now()}`;
      await prisma.apiRateLimit.create({
        data: { key: oldKey, windowKey: "2020-01-01", count: 3 },
      });
      const deletedCount = await cleanupExpiredRateLimits(7);
      expect(deletedCount).toBeGreaterThanOrEqual(1);
    } finally {
      if (prevLimit === undefined) delete process.env.RATE_LIMIT_FEEDBACK_DAILY;
      else process.env.RATE_LIMIT_FEEDBACK_DAILY = prevLimit;
    }
  });

  it("DB-01: GET /api/companies and /api/v1/tags/populars filter verified companies and support pagination", async () => {
    const unverifiedSlug = `unverified-p4-${Date.now()}`;
    const unverified = await prisma.company.create({
      data: {
        slug: unverifiedSlug,
        name: "Unverified Hidden Co",
        logoText: "UH",
        city: "Ha Noi",
        industry: "Software",
        companySize: "10-50",
        description: "Hidden company",
        verificationStatus: "unverified",
      },
    });
    createdCompanyIds.push(unverified.id);

    const companiesRes = await companiesGet(
      new Request("http://localhost:3000/api/companies?page=1&limit=2"),
    );
    expect(companiesRes.status).toBe(200);
    const companiesBody = (await companiesRes.json()) as {
      companies: Array<{ slug: string }>;
      pagination: { page: number; limit: number; total: number; totalPages: number };
    };
    expect(companiesBody.companies.length).toBeLessThanOrEqual(2);
    expect(companiesBody.pagination.limit).toBe(2);
    expect(companiesBody.companies.some((c) => c.slug === unverifiedSlug)).toBe(false);

    const tagsRes = await popularTagsGet();
    expect(tagsRes.status).toBe(200);
    const tagsBody = (await tagsRes.json()) as Array<{ slug: string }>;
    expect(tagsBody.some((t) => t.slug === unverifiedSlug)).toBe(false);
  });

  it("DB-01: admin list endpoints return pagination metadata", async () => {
    const admin = await prisma.user.create({
      data: {
        email: `p4-admin-${Date.now()}${TEST_DOMAIN}`,
        name: "Phase 4 Admin",
        role: "admin",
        adminTier: "super_admin",
        accountStatus: "active",
        passwordHash: hashPassword("AdminPass123!"),
        skills: JSON.stringify([]),
      },
    });
    createdUserIds.push(admin.id);
    const token = createSessionToken({ userId: admin.id, email: admin.email });

    const [usersRes, jobsRes, reportsRes] = await Promise.all([
      adminUsersGet(
        new Request("http://localhost:3000/api/admin/users?page=1&limit=5", {
          headers: cookieHeader(token),
        }),
      ),
      adminJobsGet(
        new Request("http://localhost:3000/api/admin/jobs?page=1&limit=5", {
          headers: cookieHeader(token),
        }),
      ),
      adminReportsGet(
        new Request("http://localhost:3000/api/admin/reports?page=1&limit=5", {
          headers: cookieHeader(token),
        }),
      ),
    ]);

    expect(usersRes.status).toBe(200);
    expect(jobsRes.status).toBe(200);
    expect(reportsRes.status).toBe(200);

    const uBody = (await usersRes.json()) as { pagination: { limit: number; total: number } };
    const jBody = (await jobsRes.json()) as { pagination: { limit: number; total: number } };
    const rBody = (await reportsRes.json()) as { pagination: { limit: number; total: number } };

    expect(uBody.pagination.limit).toBe(5);
    expect(uBody.pagination.total).toBeGreaterThanOrEqual(1);
    expect(jBody.pagination.limit).toBe(5);
    expect(rBody.pagination.limit).toBe(5);
  });

  it("DB-01: baseline PostgreSQL migration exists under prisma/migrations", () => {
    const lockPath = path.join(process.cwd(), "prisma", "migrations", "migration_lock.toml");
    const sqlPath = path.join(
      process.cwd(),
      "prisma",
      "migrations",
      "20261206000000_init",
      "migration.sql",
    );
    expect(existsSync(lockPath)).toBe(true);
    expect(existsSync(sqlPath)).toBe(true);
    expect(readFileSync(lockPath, "utf8")).toContain('provider = "postgresql"');
    expect(readFileSync(sqlPath, "utf8")).toContain('CREATE TABLE "User"');
  });
});
