import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { rewriteCvBullets } from "@/lib/cv-rewriter";
import { POST as rewriteCvPost } from "@/app/api/career-gap/rewrite-cv/route";
import { withAiEnv } from "./helpers/env";

const TEST_IP = "203.0.113.219";

afterAll(async () => {
  try {
    await prisma.apiRateLimit.deleteMany({
      where: { key: { startsWith: "cv-rewrite:" } },
    });
  } finally {
    await prisma.$disconnect();
  }
});

describe("AI CV Bullet Rewriter", () => {
  it("generates 3-5 bilingual STAR/XYZ bullet suggestions in mock fallback mode", async () =>
    withAiEnv({}, async () => {
      const enRes = await rewriteCvBullets({
        cvText:
          "Software Engineer with 4 years experience in TypeScript, React, and basic Docker deployments.",
        targetRole: "Senior Full-Stack Engineer",
        weakSkills: ["Docker"],
        missingSkills: ["Kubernetes"],
        matchedSkills: ["TypeScript", "React"],
        locale: "en",
      });
      expect(enRes.provider).toBe("mock");
      expect(enRes.locale).toBe("en");
      expect(enRes.suggestions.length).toBeGreaterThanOrEqual(3);
      expect(enRes.suggestions.length).toBeLessThanOrEqual(5);
      expect(enRes.suggestions[0]?.after.length).toBeGreaterThan(20);
      expect(enRes.suggestions[0]?.rationale.length).toBeGreaterThan(10);

      const viRes = await rewriteCvBullets({
        cvText:
          "Kỹ sư phần mềm với 3 năm kinh nghiệm Node.js và PostgreSQL cơ bản.",
        targetRole: "Backend Engineer",
        weakSkills: ["PostgreSQL"],
        missingSkills: ["Redis"],
        matchedSkills: ["Node.js"],
        locale: "vi",
      });
      expect(viRes.provider).toBe("mock");
      expect(viRes.locale).toBe("vi");
      expect(viRes.suggestions.length).toBeGreaterThanOrEqual(3);
    }));

  it("POST /api/career-gap/rewrite-cv validates payload (400) and returns suggestions with rateLimit (200)", async () =>
    withAiEnv({}, async () => {
      const badRes = await rewriteCvPost(
        new Request("http://localhost:3000/api/career-gap/rewrite-cv", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            cvText: "too short",
            targetRole: "Backend Engineer",
          }),
        }),
      );
      expect(badRes.status).toBe(400);

      const okRes = await rewriteCvPost(
        new Request("http://localhost:3000/api/career-gap/rewrite-cv", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-forwarded-for": TEST_IP,
          },
          body: JSON.stringify({
            cvText:
              "Backend Developer with 3 years experience in Node.js, PostgreSQL, and Docker.",
            targetRole: "Senior Backend Engineer",
            weakSkills: ["Docker"],
            missingSkills: ["Kubernetes"],
            matchedSkills: ["Node.js"],
            locale: "vi",
          }),
        }),
      );
      expect(okRes.status).toBe(200);
      const data = (await okRes.json()) as {
        suggestions: Array<{ skill: string; before: string; after: string; rationale: string }>;
        provider: string;
        locale: string;
        rateLimit: { limit: number; remaining: number };
      };
      expect(data.suggestions.length).toBeGreaterThanOrEqual(3);
      expect(data.locale).toBe("vi");
      expect(data.rateLimit.limit).toBeGreaterThan(0);
    }));
});
