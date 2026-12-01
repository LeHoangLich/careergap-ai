import { describe, expect, it } from "vitest";
import {
  buildJobSearchUrl,
  formatCitySlug,
  formatSeoQuery,
} from "@/lib/seo-query";
import {
  AUTH_COOKIE,
  dictionary,
  HIDE_BANNER_COOKIE,
  LOCALE_COOKIE,
  parseLocaleCookie,
} from "@/lib/i18n";

describe("formatSeoQuery", () => {
  it("converts C# into csharp", () => {
    expect(formatSeoQuery("C#")).toBe("csharp");
  });

  it("preserves standalone C++ as c++", () => {
    expect(formatSeoQuery("C++")).toBe("c++");
    expect(formatSeoQuery("  c++  ")).toBe("c++");
  });

  it("preserves .net prefix and normalizes spaces to hyphens", () => {
    expect(formatSeoQuery(".NET Core")).toBe(".net-core");
    expect(formatSeoQuery(".NET / C#")).toBe(".net-csharp");
  });

  it("normalizes slashes, pipes, percent signs, and whitespace while keeping internal dots", () => {
    expect(formatSeoQuery("React / Next.js | TypeScript")).toBe(
      "react-next.js-typescript",
    );
    expect(formatSeoQuery("Node.js")).toBe("node.js");
    expect(formatSeoQuery("100% Remote")).toBe("100-remote");
  });

  it("replaces plus sequences with hyphens when not standalone c++", () => {
    expect(formatSeoQuery("C++ / Python")).toBe("c-python");
  });

  it("returns empty string for empty or whitespace-only input", () => {
    expect(formatSeoQuery("")).toBe("");
    expect(formatSeoQuery("   ")).toBe("");
  });
});

describe("formatCitySlug", () => {
  it("returns empty string for empty or all-cities variants", () => {
    expect(formatCitySlug()).toBe("");
    expect(formatCitySlug("")).toBe("");
    expect(formatCitySlug("all")).toBe("");
    expect(formatCitySlug("All Cities")).toBe("");
    expect(formatCitySlug("all-cities")).toBe("");
  });

  it("formats Vietnamese city names and Remote into clean slugs", () => {
    expect(formatCitySlug("Ho Chi Minh")).toBe("ho-chi-minh");
    expect(formatCitySlug("Ha Noi")).toBe("ha-noi");
    expect(formatCitySlug("Da Nang")).toBe("da-nang");
    expect(formatCitySlug("Remote")).toBe("remote");
  });
});

describe("buildJobSearchUrl", () => {
  it("returns base /it-jobs path when no active filters are supplied", () => {
    expect(buildJobSearchUrl({})).toBe("/it-jobs");
    expect(buildJobSearchUrl({ query: "   ", city: "All Cities" })).toBe(
      "/it-jobs",
    );
  });

  it("builds full query string with formatted SEO query, city slug, clickSource, and searchBySkill", () => {
    expect(
      buildJobSearchUrl({
        query: "C#",
        city: "Ho Chi Minh",
        searchBySkill: true,
        clickSource: "Suggestion",
      }),
    ).toBe(
      "/it-jobs?q=csharp&city=ho-chi-minh&click_source=Suggestion&search_by_skill=true",
    );
  });

  it("omits search_by_skill when searchBySkill is false or omitted", () => {
    expect(
      buildJobSearchUrl({
        query: ".NET Core",
        city: "Ha Noi",
        searchBySkill: false,
      }),
    ).toBe("/it-jobs?q=.net-core&city=ha-noi");
  });
});

describe("i18n utilities and bilingual dictionary", () => {
  it("exports expected cookie constants", () => {
    expect(LOCALE_COOKIE).toBe("vi_locale");
    expect(AUTH_COOKIE).toBe("cg_demo_user");
    expect(HIDE_BANNER_COOKIE).toBe("hide_announcement_banner");
  });

  it("parses locale cookie values accurately", () => {
    expect(parseLocaleCookie("true")).toBe("vi");
    expect(parseLocaleCookie("vi")).toBe("vi");
    expect(parseLocaleCookie("false")).toBe("en");
    expect(parseLocaleCookie("en")).toBe("en");
    expect(parseLocaleCookie(undefined)).toBe("en");
    expect(parseLocaleCookie(null)).toBe("en");
  });

  it("provides complete non-empty EN and VI translations across all required namespaces", () => {
    for (const locale of ["en", "vi"] as const) {
      const t = dictionary[locale];
      expect(Object.keys(t.nav)).toEqual([
        "jobs",
        "careerGap",
        "companies",
        "blog",
        "myApplications",
        "recruiterPortal",
        "adminPanel",
        "signIn",
        "signOut",
        "demoLogin",
      ]);
      expect(Object.keys(t.hero)).toEqual([
        "headlineSuffix",
        "subtitle",
        "searchPlaceholder",
        "allCities",
        "searchBtn",
        "trendingLabel",
      ]);
      expect(Object.keys(t.sections)).toEqual([
        "quickActions",
        "topEmployers",
        "featuredArticles",
        "expertiseTitle",
        "viewAllJobs",
        "viewCompany",
        "analyzeGapCta",
      ]);
      expect(Object.keys(t.careerGap)).toEqual([
        "title",
        "subtitle",
        "uploadCvLabel",
        "pasteCvPlaceholder",
        "currentSkillsLabel",
        "targetJobLabel",
        "analyzeBtn",
        "matchScore",
        "matchedSkills",
        "missingSkills",
        "weakSkills",
        "roadmapTitle",
        "historyTitle",
      ]);
      expect(Object.keys(t.feedback)).toEqual([
        "tabLabel",
        "modalTitle",
        "submitBtn",
        "thankYou",
      ]);

      const assertNonEmptyStrings = (node: unknown) => {
        if (typeof node === "string") {
          expect(node.trim().length).toBeGreaterThan(0);
          return;
        }
        expect(node && typeof node === "object").toBe(true);
        for (const value of Object.values(node as Record<string, unknown>)) {
          assertNonEmptyStrings(value);
        }
      };

      assertNonEmptyStrings(t);
    }
  });
});
