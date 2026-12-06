import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { AUTH_COOKIE } from "@/lib/i18n";
import { GET as popularTagsGet } from "@/app/api/v1/tags/populars/route";
import { GET as companiesGet } from "@/app/api/companies/route";
import { GET as jobsGet } from "@/app/api/jobs/route";
import { POST as feedbackPost } from "@/app/api/feedback/route";
import {
  DELETE as demoAuthDelete,
  GET as demoAuthGet,
  POST as demoAuthPost,
} from "@/app/api/auth/demo/route";

const createdFeedbackIds: string[] = [];
const createdUserEmails: string[] = [];
const TEST_EMAIL_DOMAIN = "@test.careergapai.local";

afterAll(async () => {
  try {
    await prisma.feedback.deleteMany({
      where: {
        OR: [
          { id: { in: createdFeedbackIds } },
          { email: { endsWith: TEST_EMAIL_DOMAIN } },
        ],
      },
    });

    await prisma.user.deleteMany({
      where: {
        AND: [
          { email: { not: "demo@careergapai.vn" } },
          {
            OR: [
              { email: { in: createdUserEmails } },
              { email: { endsWith: TEST_EMAIL_DOMAIN } },
            ],
          },
        ],
      },
    });
  } finally {
    await prisma.$disconnect();
  }
});

describe("GET /api/v1/tags/populars", () => {
  it("returns non-empty array with both 'Skill and Title' and 'Company' categories", async () => {
    const res = await popularTagsGet();
    expect(res.status).toBe(200);

    const data = (await res.json()) as Array<{
      name: string;
      slug: string;
      category: string;
    }>;

    expect(Array.isArray(data)).toBe(true);
    expect(data.length).toBeGreaterThan(20);

    const skillTags = data.filter((item) => item.category === "Skill and Title");
    const companyTags = data.filter((item) => item.category === "Company");

    expect(skillTags.length).toBeGreaterThanOrEqual(20);
    expect(companyTags.length).toBeGreaterThanOrEqual(6);

    for (const item of data) {
      expect(typeof item.name).toBe("string");
      expect(item.name.length).toBeGreaterThan(0);
      expect(typeof item.slug).toBe("string");
      expect(item.slug.length).toBeGreaterThan(0);
      expect(["Skill and Title", "Company"]).toContain(item.category);
    }

    // Highest popularity seeded skill ("AI", popularity 99) appears first among skills
    expect(skillTags[0]?.name).toBe("AI");
    expect(skillTags[0]?.slug).toBe("ai");

    // Special-character skills have expected SEO slugs
    expect(skillTags.find((t) => t.name === "C#")?.slug).toBe("csharp");
    expect(skillTags.find((t) => t.name === "C++")?.slug).toBe("c++");
    expect(skillTags.find((t) => t.name === ".NET")?.slug).toBe(".net");
  });
});

describe("GET /api/jobs", () => {
  it("returns serialized array fields and hot jobs ordered first", async () => {
    const res = await jobsGet(new Request("http://localhost:3000/api/jobs"));
    expect(res.status).toBe(200);

    const payload = (await res.json()) as {
      total: number;
      jobs: Array<{
        id: string;
        slug: string;
        title: string;
        citySlug: string;
        isHot: boolean;
        skills: string[];
        skillSlugs: string[];
        requirements: string[];
        benefits: string[];
        company: { name: string; slug: string };
      }>;
    };

    expect(payload.total).toBeGreaterThanOrEqual(12);
    expect(payload.jobs.length).toBe(payload.total);

    const firstNonHotIdx = payload.jobs.findIndex((j) => !j.isHot);
    if (firstNonHotIdx !== -1) {
      for (const job of payload.jobs.slice(firstNonHotIdx)) {
        expect(job.isHot).toBe(false);
      }
    }

    for (const job of payload.jobs) {
      expect(Array.isArray(job.skills)).toBe(true);
      expect(Array.isArray(job.skillSlugs)).toBe(true);
      expect(Array.isArray(job.requirements)).toBe(true);
      expect(Array.isArray(job.benefits)).toBe(true);
      expect(job.company.name.length).toBeGreaterThan(0);
    }
  });

  it("filters accurately by q=csharp, q=c++, q=.net, and company substring", async () => {
    const csharpRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?q=csharp"),
    );
    expect(csharpRes.status).toBe(200);
    const csharpData = (await csharpRes.json()) as {
      total: number;
      jobs: Array<{ skills: string[]; skillSlugs: string[] }>;
    };
    expect(csharpData.total).toBeGreaterThanOrEqual(1);
    for (const job of csharpData.jobs) {
      expect(job.skills).toContain("C#");
      expect(job.skillSlugs).toContain("csharp");
    }

    const cppRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?q=c%2B%2B"),
    );
    const cppData = (await cppRes.json()) as {
      total: number;
      jobs: Array<{ skills: string[]; skillSlugs: string[] }>;
    };
    expect(cppData.total).toBeGreaterThanOrEqual(1);
    for (const job of cppData.jobs) {
      expect(job.skills).toContain("C++");
    }

    const dotnetRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?q=.net"),
    );
    const dotnetData = (await dotnetRes.json()) as {
      total: number;
      jobs: Array<{ skills: string[]; skillSlugs: string[] }>;
    };
    expect(dotnetData.total).toBeGreaterThanOrEqual(1);
    for (const job of dotnetData.jobs) {
      expect(job.skills).toContain(".NET");
    }

    const companyRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?q=motorola"),
    );
    const companyData = (await companyRes.json()) as {
      total: number;
      jobs: Array<{ company: { slug: string } }>;
    };
    expect(companyData.total).toBeGreaterThanOrEqual(1);
    for (const job of companyData.jobs) {
      expect(job.company.slug).toBe("motorola-solutions");
    }
  });

  it("filters accurately by city=ho-chi-minh, city=all, and level", async () => {
    const hcmRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?city=ho-chi-minh"),
    );
    expect(hcmRes.status).toBe(200);
    const hcmData = (await hcmRes.json()) as {
      total: number;
      jobs: Array<{ citySlug: string; city: string }>;
    };
    expect(hcmData.total).toBeGreaterThanOrEqual(1);
    for (const job of hcmData.jobs) {
      expect(job.citySlug).toBe("ho-chi-minh");
    }

    const allRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?city=all"),
    );
    const allData = (await allRes.json()) as {
      total: number;
      jobs: Array<{ citySlug: string }>;
    };
    expect(allData.total).toBeGreaterThan(hcmData.total);

    const seniorRes = await jobsGet(
      new Request("http://localhost:3000/api/jobs?level=Senior"),
    );
    const seniorData = (await seniorRes.json()) as {
      total: number;
      jobs: Array<{ level: string }>;
    };
    expect(seniorData.total).toBeGreaterThanOrEqual(1);
    for (const job of seniorData.jobs) {
      expect(job.level).toBe("Senior");
    }
  });
});

describe("POST /api/feedback", () => {
  it("returns 400 when detail is too short, email is invalid, or body is non-object JSON", async () => {
    const shortDetailRes = await feedbackPost(
      new Request("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: "Bug Report",
          email: `valid${TEST_EMAIL_DOMAIN}`,
          detail: "abc",
        }),
      }),
    );
    expect(shortDetailRes.status).toBe(400);
    const shortDetailErr = (await shortDetailRes.json()) as { error?: string };
    expect(typeof shortDetailErr.error).toBe("string");

    const badEmailRes = await feedbackPost(
      new Request("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: "Feature Request",
          email: "not-an-email",
          detail: "Please add salary comparison chart.",
        }),
      }),
    );
    expect(badEmailRes.status).toBe(400);
    const badEmailErr = (await badEmailRes.json()) as { error?: string };
    expect(typeof badEmailErr.error).toBe("string");

    const nullJsonRes = await feedbackPost(
      new Request("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "null",
      }),
    );
    expect(nullJsonRes.status).toBe(400);
  });

  it("saves valid feedback in SQLite and returns 201 with feedbackId", async () => {
    const res = await feedbackPost(
      new Request("http://localhost:3000/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic: "Career Gap Roadmap",
          email: `feedback-check${TEST_EMAIL_DOMAIN}`,
          detail: "Love the milestone breakdown for C# and Cloud roles!",
        }),
      }),
    );

    expect(res.status).toBe(201);
    const payload = (await res.json()) as { ok: boolean; feedbackId: string };
    expect(payload.ok).toBe(true);
    expect(typeof payload.feedbackId).toBe("string");
    expect(payload.feedbackId.length).toBeGreaterThan(0);
    createdFeedbackIds.push(payload.feedbackId);

    const saved = await prisma.feedback.findUnique({
      where: { id: payload.feedbackId },
    });
    expect(saved).not.toBeNull();
    expect(saved?.rating).toBe(5);
    expect(saved?.topic).toBe("Career Gap Roadmap");
  });
});

describe("/api/auth/demo (GET, POST, DELETE)", () => {
  it("POST returns seeded demo user demo@careergapai.vn, ignores arbitrary emails, and sets signed HttpOnly AUTH_COOKIE", async () => {
    const res = await demoAuthPost(
      new Request("http://localhost:3000/api/auth/demo", { method: "POST" }),
    );
    expect(res.status).toBe(200);

    const payload = (await res.json()) as {
      user: {
        id: string;
        email: string;
        name: string;
        skills: string[];
      };
    };

    expect(payload.user.email).toBe("demo@careergapai.vn");
    expect(payload.user.name).toBe("Nguyen Minh Khoa");
    expect(Array.isArray(payload.user.skills)).toBe(true);
    expect(payload.user.skills).toContain("TypeScript");

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${AUTH_COOKIE}=`);
    expect(setCookie.toLowerCase()).toContain("httponly");
    expect(setCookie.toLowerCase()).toContain("max-age=2592000");

    // Extract signed cookie value and verify GET accepts it
    const cookiePair = setCookie.split(";")[0] ?? "";
    const authRes = await demoAuthGet(
      new Request("http://localhost:3000/api/auth/demo", {
        headers: { Cookie: cookiePair },
      }),
    );
    expect(authRes.status).toBe(200);
    const authPayload = (await authRes.json()) as {
      user: { email: string; name: string; skills: string[] } | null;
    };
    expect(authPayload.user?.email).toBe("demo@careergapai.vn");
    expect(authPayload.user?.name).toBe("Nguyen Minh Khoa");
    expect(authPayload.user?.skills).toContain("React");
  });

  it("GET rejects unsigned plain-text email cookies and malformed percent-encoded cookies, and DELETE clears AUTH_COOKIE", async () => {
    const unauthRes = await demoAuthGet(
      new Request("http://localhost:3000/api/auth/demo"),
    );
    expect(unauthRes.status).toBe(200);
    expect(await unauthRes.json()).toEqual({ user: null });

    const unsignedRes = await demoAuthGet(
      new Request("http://localhost:3000/api/auth/demo", {
        headers: {
          Cookie: `${AUTH_COOKIE}=demo@careergapai.vn`,
        },
      }),
    );
    expect(unsignedRes.status).toBe(200);
    expect(await unsignedRes.json()).toEqual({ user: null });

    const malformedRes = await demoAuthGet(
      new Request("http://localhost:3000/api/auth/demo", {
        headers: {
          Cookie: `${AUTH_COOKIE}=%E0%A4%A`,
        },
      }),
    );
    expect(malformedRes.status).toBe(200);
    expect(await malformedRes.json()).toEqual({ user: null });

    const delRes = await demoAuthDelete();
    expect(delRes.status).toBe(200);
    expect(await delRes.json()).toEqual({ ok: true, user: null });
    const delCookie = delRes.headers.get("set-cookie") ?? "";
    expect(delCookie).toContain(`${AUTH_COOKIE}=`);
  });

  it("POST with { role: 'recruiter' } returns recruiter@careergapai.vn linked to careergap-sandbox and sets AUTH_COOKIE", async () => {
    const res = await demoAuthPost(
      new Request("http://localhost:3000/api/auth/demo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: "recruiter" }),
      }),
    );
    expect(res.status).toBe(200);

    const payload = (await res.json()) as {
      user: {
        id: string;
        email: string;
        name: string;
        role: string;
        companyId: string | null;
        skills: string[];
      };
    };

    const sandboxCompany = await prisma.company.findUnique({
      where: { slug: "careergap-sandbox" },
      select: { id: true },
    });

    expect(sandboxCompany).not.toBeNull();
    expect(payload.user.email).toBe("recruiter@careergapai.vn");
    expect(payload.user.role).toBe("recruiter");
    expect(payload.user.companyId).toBe(sandboxCompany?.id);

    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${AUTH_COOKIE}=`);
  });

  it("POST returns 403 and sets no AUTH_COOKIE when ENABLE_DEMO_AUTH is false", async () => {
    const previous = process.env.ENABLE_DEMO_AUTH;
    process.env.ENABLE_DEMO_AUTH = "false";
    try {
      const res = await demoAuthPost(
        new Request("http://localhost:3000/api/auth/demo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ role: "recruiter" }),
        }),
      );
      expect(res.status).toBe(403);
      const setCookie = res.headers.get("set-cookie") ?? "";
      expect(setCookie).not.toContain(`${AUTH_COOKIE}=`);
    } finally {
      if (previous === undefined) {
        delete process.env.ENABLE_DEMO_AUTH;
      } else {
        process.env.ENABLE_DEMO_AUTH = previous;
      }
    }
  });
});

describe("GET /api/companies", () => {
  it("returns 200 with non-empty companies array ordered by name ascending", async () => {
    const res = await companiesGet(new Request("http://localhost:3000/api/companies"));
    expect(res.status).toBe(200);

    const payload = (await res.json()) as {
      companies: Array<{ id: string; name: string; slug: string }>;
    };

    expect(Array.isArray(payload.companies)).toBe(true);
    expect(payload.companies.length).toBeGreaterThan(0);

    for (let i = 0; i < payload.companies.length; i += 1) {
      const company = payload.companies[i];
      expect(typeof company.id).toBe("string");
      expect(company.id.length).toBeGreaterThan(0);
      expect(typeof company.name).toBe("string");
      expect(company.name.length).toBeGreaterThan(0);
      expect(typeof company.slug).toBe("string");
      expect(company.slug.length).toBeGreaterThan(0);

      if (i > 0) {
        expect(
          payload.companies[i - 1].name.localeCompare(company.name),
        ).toBeLessThanOrEqual(0);
      }
    }
  });
});
