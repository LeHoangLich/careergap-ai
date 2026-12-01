import { afterAll, describe, expect, it } from "vitest";
import { createSessionToken, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { computeGapDiff } from "@/lib/gap-diff";
import { AUTH_COOKIE } from "@/lib/i18n";
import {
  GET as profileGet,
  PATCH as profilePatch,
} from "@/app/api/profile/route";

const TEST_DOMAIN = "@profile-diff-test.careergapai.local";
const createdUserIds: string[] = [];

function cookieHeader(token: string) {
  return { cookie: `${AUTH_COOKIE}=${encodeURIComponent(token)}` };
}

afterAll(async () => {
  try {
    if (createdUserIds.length > 0) {
      await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
    }
  } finally {
    await prisma.$disconnect();
  }
});

describe("Profile API, Gap Diff & Seeded Blog Content", () => {
  it("enforces 401 on /api/profile for guests and updates name, phone, and deduped skills", async () => {
    const guestRes = await profileGet(
      new Request("http://localhost/api/profile"),
    );
    expect(guestRes.status).toBe(401);

    const user = await prisma.user.create({
      data: {
        email: `prof-${Date.now()}${TEST_DOMAIN}`,
        name: "Old Name",
        passwordHash: hashPassword("Password123!"),
        role: "candidate",
        accountStatus: "active",
      },
    });
    createdUserIds.push(user.id);
    const token = createSessionToken({ userId: user.id, email: user.email });

    const badRes = await profilePatch(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(token) },
        body: JSON.stringify({ name: "A", skills: [] }),
      }),
    );
    expect(badRes.status).toBe(400);

    const okRes = await profilePatch(
      new Request("http://localhost/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json", ...cookieHeader(token) },
        body: JSON.stringify({
          name: "New Candidate Name",
          phone: "0901234567",
          skills: ["TypeScript", "typescript", "Docker", "  React  "],
        }),
      }),
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as {
      user: { name: string; phone: string | null; skills: string[] };
    };
    expect(body.user.name).toBe("New Candidate Name");
    expect(body.user.phone).toBe("0901234567");
    expect(body.user.skills).toEqual(["TypeScript", "Docker", "React"]);
  });

  it("computes before/after gap diff accurately", () => {
    const diff = computeGapDiff(
      {
        id: "before",
        targetRole: "Backend Engineer",
        matchScore: 55,
        totalGapHours: 48,
        matchedSkills: ["TypeScript"],
        weakSkills: ["PostgreSQL"],
        missingSkills: ["Docker", "Kubernetes"],
        createdAt: "2026-11-01T00:00:00.000Z",
      },
      {
        id: "after",
        targetRole: "Backend Engineer",
        matchScore: 80,
        totalGapHours: 20,
        matchedSkills: ["TypeScript", "PostgreSQL", "Docker"],
        weakSkills: [],
        missingSkills: ["Kubernetes"],
        createdAt: "2026-11-15T00:00:00.000Z",
      },
    );

    expect(diff.scoreDelta).toBe(25);
    expect(diff.gapHoursDelta).toBe(-28);
    expect(diff.sameRole).toBe(true);
    expect(diff.newlyMatchedSkills).toEqual(["PostgreSQL", "Docker"]);
    expect(diff.resolvedMissingSkills).toEqual(["Docker"]);
    expect(diff.newlyMissingSkills).toEqual([]);
  });

  it("excludes weakSkills and cross-role disappearances from resolvedMissingSkills and sets sameRole", () => {
    const weakOnlyDiff = computeGapDiff(
      {
        id: "b1",
        targetRole: "Backend Engineer",
        matchScore: 50,
        matchedSkills: ["TypeScript"],
        weakSkills: [],
        missingSkills: ["Docker", "Kubernetes"],
        createdAt: "2026-11-01T00:00:00.000Z",
      },
      {
        id: "a1",
        targetRole: " backend engineer ",
        matchScore: 60,
        matchedSkills: ["TypeScript"],
        weakSkills: ["Docker"],
        missingSkills: ["Kubernetes"],
        createdAt: "2026-11-10T00:00:00.000Z",
      },
    );
    expect(weakOnlyDiff.sameRole).toBe(true);
    expect(weakOnlyDiff.resolvedMissingSkills).toEqual([]);

    const crossRoleDiff = computeGapDiff(
      {
        id: "b2",
        targetRole: "Backend Engineer",
        matchScore: 50,
        matchedSkills: ["TypeScript"],
        weakSkills: [],
        missingSkills: ["Kubernetes", "Docker"],
        createdAt: "2026-11-01T00:00:00.000Z",
      },
      {
        id: "a2",
        targetRole: "Frontend Engineer",
        matchScore: 75,
        matchedSkills: ["TypeScript", "React"],
        weakSkills: [],
        missingSkills: ["Next.js"],
        createdAt: "2026-11-12T00:00:00.000Z",
      },
    );
    expect(crossRoleDiff.sameRole).toBe(false);
    expect(crossRoleDiff.resolvedMissingSkills).toEqual([]);
  });

  it("seeds full bilingual content for all articles", async () => {
    const articles = await prisma.article.findMany();
    expect(articles.length).toBeGreaterThanOrEqual(6);
    for (const article of articles) {
      expect(article.content.trim().length).toBeGreaterThan(50);
      expect(article.contentVi.trim().length).toBeGreaterThan(50);
    }
  });
});
