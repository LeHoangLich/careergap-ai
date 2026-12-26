import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/db";
import { buildJobSearchUrl } from "@/lib/seo-query";
import {
  buildJobsBoardHref,
  EXPERTISE_CATEGORIES,
  filterSerializedJobs,
  formatDisplayDate,
  formatSalaryRange,
  LEVEL_OPTIONS,
  pickSearchParam,
  serializeJobRecord,
} from "@/lib/job-filters";
import { ExpertiseAccordion } from "@/components/ExpertiseAccordion";
import HomePage from "@/app/page";
import ItJobsPage from "@/app/it-jobs/page";
import JobDetailPage, {
  generateMetadata as generateJobMetadata,
} from "@/app/it-jobs/[slug]/page";
import CompaniesPage from "@/app/companies/page";
import BlogPage from "@/app/blog/page";

afterAll(async () => {
  await prisma.$disconnect();
});

describe("serializeJobRecord & filterSerializedJobs on seeded database", () => {
  it("matches special-character queries (csharp, C#, c++, .net, node.js, ai) identically to /api/jobs", async () => {
    const rawRecords = await prisma.job.findMany({
      include: { company: true },
      orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
    });
    const allJobs = rawRecords.map(serializeJobRecord);
    expect(allJobs.length).toBeGreaterThanOrEqual(12);

    const csharpSlugMatches = filterSerializedJobs(allJobs, { q: "csharp" });
    const csharpRawMatches = filterSerializedJobs(allJobs, { q: "C#" });
    expect(csharpSlugMatches.length).toBeGreaterThanOrEqual(1);
    expect(csharpSlugMatches.map((j) => j.slug)).toEqual(
      csharpRawMatches.map((j) => j.slug),
    );
    for (const job of csharpSlugMatches) {
      expect(job.skills).toContain("C#");
      expect(job.skillSlugs).toContain("csharp");
    }

    const cppMatches = filterSerializedJobs(allJobs, { q: "c++" });
    const cppUpperMatches = filterSerializedJobs(allJobs, { q: "C++" });
    expect(cppMatches.length).toBeGreaterThanOrEqual(1);
    expect(cppMatches.map((j) => j.slug)).toEqual(
      cppUpperMatches.map((j) => j.slug),
    );
    for (const job of cppMatches) {
      expect(job.skills).toContain("C++");
    }

    const dotnetMatches = filterSerializedJobs(allJobs, { q: ".net" });
    const dotnetUpperMatches = filterSerializedJobs(allJobs, { q: ".NET" });
    expect(dotnetMatches.length).toBeGreaterThanOrEqual(1);
    expect(dotnetMatches.map((j) => j.slug)).toEqual(
      dotnetUpperMatches.map((j) => j.slug),
    );
    for (const job of dotnetMatches) {
      expect(job.skills).toContain(".NET");
    }

    const nodeJsMatches = filterSerializedJobs(allJobs, { q: "node.js" });
    expect(nodeJsMatches.length).toBeGreaterThanOrEqual(1);
    for (const job of nodeJsMatches) {
      expect(job.skillSlugs).toContain("node.js");
    }

    const aiMatches = filterSerializedJobs(allJobs, { q: "ai" });
    expect(aiMatches.length).toBeGreaterThanOrEqual(1);
    for (const job of aiMatches) {
      const hasAiSkill = job.skillSlugs.includes("ai");
      const hasStandaloneAiWord = /\bai\b/i.test(
        `${job.title} ${job.company.name} ${job.summary}`,
      );
      expect(hasAiSkill || hasStandaloneAiWord).toBe(true);
    }

    const pytorchMatches = filterSerializedJobs(allJobs, { q: "pytorch" });
    expect(pytorchMatches.length).toBeGreaterThanOrEqual(1);
    expect(
      pytorchMatches.some((j) => j.slug === "mlops-ai-infrastructure-engineer-fpt"),
    ).toBe(true);

    const kafkaMatches = filterSerializedJobs(allJobs, { q: "kafka" });
    expect(kafkaMatches.length).toBeGreaterThanOrEqual(1);
    for (const job of kafkaMatches) {
      expect(job.company.slug).toBe("grab-vietnam");
    }
  });

  it("combines q, city, and level filters accurately and returns empty array when unmatched", async () => {
    const rawRecords = await prisma.job.findMany({
      include: { company: true },
      orderBy: [{ isHot: "desc" }, { createdAt: "desc" }],
    });
    const allJobs = rawRecords.map(serializeJobRecord);

    const hcmSenior = filterSerializedJobs(allJobs, {
      city: "ho-chi-minh",
      level: "Senior",
    });
    expect(hcmSenior.length).toBeGreaterThanOrEqual(1);
    for (const job of hcmSenior) {
      expect(job.citySlug).toBe("ho-chi-minh");
      expect(job.level).toBe("Senior");
    }

    const allWithAllFilters = filterSerializedJobs(allJobs, {
      city: "All Cities",
      level: "All",
    });
    expect(allWithAllFilters.length).toBe(allJobs.length);

    const unmatched = filterSerializedJobs(allJobs, {
      q: "nonexistent-cobol-mainframe-xyz",
    });
    expect(unmatched).toEqual([]);
  });
});

describe("URL, salary, searchParam, and expertise helpers", () => {
  it("builds clean /it-jobs filter URLs preserving special-character queries", () => {
    expect(LEVEL_OPTIONS).toEqual([
      "All",
      "Intern",
      "Fresher",
      "Junior",
      "Mid-Senior",
      "Senior",
      "Lead",
    ]);

    expect(buildJobsBoardHref({})).toBe("/it-jobs");
    expect(
      buildJobsBoardHref({ q: "  ", city: "All Cities", level: "All" }),
    ).toBe("/it-jobs");
    expect(
      buildJobsBoardHref({
        q: "c++",
        city: "Ho Chi Minh",
        level: "Senior",
      }),
    ).toBe("/it-jobs?q=c%2B%2B&city=ho-chi-minh&level=Senior");
    expect(
      buildJobsBoardHref({
        q: ".net",
        city: "da-nang",
        level: "All",
      }),
    ).toBe("/it-jobs?q=.net&city=da-nang");
  });

  it("formats salary ranges, display dates, and extracts Next.js searchParams safely", () => {
    expect(formatSalaryRange(2800, 4500, "USD")).toBe("$2,800 - $4,500 USD");
    expect(formatSalaryRange(1000, 1700)).toBe("$1,000 - $1,700 USD");

    expect(formatDisplayDate("2026-02-15T08:00:00.000Z", "en")).toContain("2026");
    expect(formatDisplayDate("2026-02-15T08:00:00.000Z", "vi")).toContain("2026");
    expect(formatDisplayDate("invalid-date", "en")).toBe("");

    expect(pickSearchParam("  csharp ")).toBe("csharp");
    expect(pickSearchParam(["c++", "java"])).toBe("c++");
    expect(pickSearchParam([])).toBe("");
    expect(pickSearchParam(undefined)).toBe("");
  });

  it("provides 6 bilingual ITviec-style expertise categories with valid skill search URLs", () => {
    expect(EXPERTISE_CATEGORIES).toHaveLength(6);
    for (const cat of EXPERTISE_CATEGORIES) {
      expect(cat.id.length).toBeGreaterThan(0);
      expect(cat.titleEn.length).toBeGreaterThan(0);
      expect(cat.titleVi.length).toBeGreaterThan(0);
      expect(cat.skills.length).toBeGreaterThanOrEqual(4);
      for (const skill of cat.skills) {
        const href = buildJobSearchUrl({ query: skill, searchBySkill: true });
        expect(href.startsWith("/it-jobs?q=")).toBe(true);
        expect(href).toContain("search_by_skill=true");
      }
    }
  });
});

describe("Task 6 page and component exports", () => {
  it("exports ExpertiseAccordion, all 5 App Router pages, and resolves dynamic job metadata", async () => {
    expect(typeof ExpertiseAccordion).toBe("function");
    expect(typeof HomePage).toBe("function");
    expect(typeof ItJobsPage).toBe("function");
    expect(typeof JobDetailPage).toBe("function");
    expect(typeof generateJobMetadata).toBe("function");
    expect(typeof CompaniesPage).toBe("function");
    expect(typeof BlogPage).toBe("function");

    const foundMeta = await generateJobMetadata({
      params: Promise.resolve({ slug: "senior-ai-llm-engineer-naver" }),
    });
    expect(foundMeta.title).toContain("Senior AI / LLM Engineer");
    expect(foundMeta.title).toContain("NAVER Vietnam");

    const missingMeta = await generateJobMetadata({
      params: Promise.resolve({ slug: "non-existent-job-slug" }),
    });
    expect(missingMeta.title).toBe("Job Not Found | CareerGap AI");
  });
});
