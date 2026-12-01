import { afterAll, describe, expect, it } from "vitest";
import { parseJson, parseJsonArray, prisma } from "@/lib/db";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("JSON helpers in @/lib/db", () => {
  it("parses valid JSON string arrays into string[]", () => {
    expect(parseJsonArray('["React","TypeScript"]')).toEqual([
      "React",
      "TypeScript",
    ]);
  });

  it("returns empty array for invalid JSON, empty input, or non-array values", () => {
    expect(parseJsonArray("invalid")).toEqual([]);
    expect(parseJsonArray(null)).toEqual([]);
    expect(parseJsonArray(undefined)).toEqual([]);
    expect(parseJsonArray("")).toEqual([]);
    expect(parseJsonArray('{"not":"an-array"}')).toEqual([]);
  });

  it("parses generic JSON values with parseJson and falls back safely on error", () => {
    expect(parseJson<{ score: number }>('{"score":88}', { score: 0 })).toEqual({
      score: 88,
    });
    expect(parseJson<{ score: number }>("invalid-json", { score: 0 })).toEqual({
      score: 0,
    });
    expect(parseJson<string[]>(null, ["fallback"])).toEqual(["fallback"]);
    expect(parseJson<string[]>("null", ["fallback"])).toEqual(["fallback"]);
  });
});

describe("SQLite Prisma schema & ITviec-style seed data", () => {
  it("seeds demo candidate user demo@careergapai.vn", async () => {
    const user = await prisma.user.findUnique({
      where: { email: "demo@careergapai.vn" },
    });

    expect(user).not.toBeNull();
    expect(user?.name).toBe("Nguyen Minh Khoa");
    expect(parseJsonArray(user?.skills)).toEqual([
      "TypeScript",
      "React",
      "JavaScript",
      "Git",
      "REST API",
    ]);
  });

  it("seeds at least 6 companies with at least 4 top employers", async () => {
    const totalCompanies = await prisma.company.count();
    const topEmployers = await prisma.company.count({
      where: { isTopEmployer: true },
    });

    expect(totalCompanies).toBeGreaterThanOrEqual(6);
    expect(topEmployers).toBeGreaterThanOrEqual(4);
  });

  it("seeds at least 12 diverse IT jobs across cities including csharp, c++, .net, and ai skillSlugs", async () => {
    const jobs = await prisma.job.findMany({
      include: { company: true },
    });

    expect(jobs.length).toBeGreaterThanOrEqual(12);

    for (const requiredSlug of ["csharp", "c++", ".net", "ai"]) {
      const matching = jobs.filter((job) =>
        parseJsonArray(job.skillSlugs).includes(requiredSlug),
      );
      expect(
        matching.length,
        `Expected at least one job with skillSlug "${requiredSlug}"`,
      ).toBeGreaterThanOrEqual(1);
    }

    const citySlugs = new Set(jobs.map((job) => job.citySlug));
    expect(citySlugs.has("ho-chi-minh")).toBe(true);
    expect(citySlugs.has("ha-noi")).toBe(true);
    expect(citySlugs.has("da-nang")).toBe(true);
    expect(citySlugs.has("remote")).toBe(true);
  });

  it("seeds at least 20 skill tags including all 8 trending tags", async () => {
    const tags = await prisma.skillTag.findMany();
    expect(tags.length).toBeGreaterThanOrEqual(20);

    const tagNames = new Set(tags.map((tag) => tag.name));
    for (const trending of [
      "AI",
      "Cloud",
      "SQL",
      "Security",
      "Java",
      "AWS",
      "Design",
      "Tester",
    ]) {
      expect(tagNames.has(trending)).toBe(true);
    }
  });

  it("seeds at least 6 bilingual articles with at least 2 featured articles", async () => {
    const articles = await prisma.article.findMany();
    expect(articles.length).toBeGreaterThanOrEqual(6);

    const featuredArticles = articles.filter((article) => article.featured);
    expect(featuredArticles.length).toBeGreaterThanOrEqual(2);

    for (const article of articles) {
      expect(article.title.trim().length).toBeGreaterThan(0);
      expect(article.titleVi.trim().length).toBeGreaterThan(0);
      expect(article.excerpt.trim().length).toBeGreaterThan(0);
      expect(article.excerptVi.trim().length).toBeGreaterThan(0);
    }
  });

  it("seeds sandbox company, recruiter@careergapai.vn, and at least 1 sandbox job", async () => {
    const sandboxCompany = await prisma.company.findUnique({
      where: { slug: "careergap-sandbox" },
    });

    expect(sandboxCompany).not.toBeNull();

    const recruiter = await prisma.user.findUnique({
      where: { email: "recruiter@careergapai.vn" },
    });

    expect(recruiter).not.toBeNull();
    expect(recruiter?.role).toBe("recruiter");
    expect(recruiter?.companyId).toBe(sandboxCompany?.id);

    const sandboxJobsCount = await prisma.job.count({
      where: { companyId: sandboxCompany!.id },
    });

    expect(sandboxJobsCount).toBeGreaterThanOrEqual(1);
  });

  it("seeds admin user admin@careergapai.vn with admin role and active accountStatus", async () => {
    const admin = await prisma.user.findUnique({
      where: { email: "admin@careergapai.vn" },
    });

    expect(admin).not.toBeNull();
    expect(admin?.role).toBe("admin");
    expect(admin?.accountStatus).toBe("active");
  });
});
