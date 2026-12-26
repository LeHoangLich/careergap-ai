import { describe, expect, it } from "vitest";
import { buildJobSearchUrl } from "@/lib/seo-query";
import {
  buildHideBannerCookieString,
  buildLocaleCookieString,
  CITY_OPTIONS,
  FEEDBACK_TOPICS,
  filterPopularTags,
  getSecondsUntilEndOfDay,
  getUserInitials,
  mergePendingCustomSkills,
  normalizeCityOption,
  readCookieValue,
  TRENDING_TAGS,
  validateFeedbackInput,
  type PopularTagOption,
} from "@/lib/ui-helpers";
import {
  LanguageProvider,
  useLanguage,
} from "@/components/LanguageProvider";
import {
  ANNOUNCEMENT_COPY,
  AnnouncementBanner,
} from "@/components/AnnouncementBanner";
import { Navbar } from "@/components/Navbar";
import { HeroSearch } from "@/components/HeroSearch";
import { FeedbackWidget } from "@/components/FeedbackWidget";
import { Footer } from "@/components/Footer";

const SAMPLE_TAGS: PopularTagOption[] = [
  { name: "TypeScript", slug: "typescript", category: "Skill and Title" },
  { name: "React", slug: "react", category: "Skill and Title" },
  { name: "C#", slug: "csharp", category: "Skill and Title" },
  { name: ".NET", slug: ".net", category: "Skill and Title" },
  { name: "Java", slug: "java", category: "Skill and Title" },
  { name: "JavaScript", slug: "javascript", category: "Skill and Title" },
  { name: "FPT Software", slug: "fpt-software", category: "Company" },
  { name: "NAB Innovation Centre Vietnam", slug: "nab-vietnam", category: "Company" },
  { name: "VNG Corporation", slug: "vng-corporation", category: "Company" },
];

describe("cookie helpers", () => {
  it("reads cookie values accurately from document.cookie headers", () => {
    const cookieStr =
      "vi_locale=true; cg_demo_user=demo%40careergapai.vn; token=abc=123";
    expect(readCookieValue(cookieStr, "vi_locale")).toBe("true");
    expect(readCookieValue(cookieStr, "cg_demo_user")).toBe(
      "demo@careergapai.vn",
    );
    expect(readCookieValue(cookieStr, "token")).toBe("abc=123");
    expect(readCookieValue(cookieStr, "missing")).toBeUndefined();
    expect(readCookieValue("", "vi_locale")).toBeUndefined();
    expect(readCookieValue(undefined, "vi_locale")).toBeUndefined();
  });

  it("formats vi_locale cookie string with exact attributes", () => {
    expect(buildLocaleCookieString("vi")).toBe(
      "vi_locale=true; path=/; max-age=31536000; SameSite=Lax",
    );
    expect(buildLocaleCookieString("en")).toBe(
      "vi_locale=false; path=/; max-age=31536000; SameSite=Lax",
    );
  });

  it("builds hide_announcement_banner cookie lasting until end of day", () => {
    const noon = new Date(2026, 10, 28, 12, 0, 0, 0);
    const seconds = getSecondsUntilEndOfDay(noon);
    expect(seconds).toBe(11 * 3600 + 59 * 60 + 59);

    const cookie = buildHideBannerCookieString(noon);
    expect(cookie).toBe(
      `hide_announcement_banner=true; path=/; max-age=${seconds}; SameSite=Lax`,
    );

    const lastMillisecond = new Date(2026, 10, 28, 23, 59, 59, 900);
    expect(getSecondsUntilEndOfDay(lastMillisecond)).toBe(1);
  });
});

describe("city & trending search helpers", () => {
  it("exposes expected city options and normalizes slugs and labels", () => {
    expect(CITY_OPTIONS.length).toBe(65); // All Cities + 63 Vietnam provinces/cities + Remote
    expect(CITY_OPTIONS.slice(0, 4)).toEqual([
      "All Cities",
      "Ho Chi Minh",
      "Ha Noi",
      "Da Nang",
    ]);
    expect(CITY_OPTIONS[CITY_OPTIONS.length - 1]).toBe("Remote");
    expect(CITY_OPTIONS).toContain("Can Tho");

    expect(normalizeCityOption("ho-chi-minh")).toBe("Ho Chi Minh");
    expect(normalizeCityOption("Ho Chi Minh")).toBe("Ho Chi Minh");
    expect(normalizeCityOption("ha-noi")).toBe("Ha Noi");
    expect(normalizeCityOption("da-nang")).toBe("Da Nang");
    expect(normalizeCityOption("remote")).toBe("Remote");
    expect(normalizeCityOption("All Cities")).toBe("All Cities");
    expect(normalizeCityOption("")).toBe("All Cities");
    expect(normalizeCityOption(undefined)).toBe("All Cities");
  });

  it("exposes all 11 trending tags and builds valid suggestion URLs", () => {
    expect(TRENDING_TAGS).toEqual([
      "AI",
      "Cloud",
      "SQL",
      "Security",
      "Java",
      "AWS",
      "Design",
      "Tester",
      "C#",
      ".NET",
      "C++",
    ]);

    expect(
      buildJobSearchUrl({
        query: "C#",
        searchBySkill: true,
        clickSource: "Suggestion",
      }),
    ).toBe("/it-jobs?q=csharp&click_source=Suggestion&search_by_skill=true");

    expect(
      buildJobSearchUrl({
        query: "C++",
        searchBySkill: true,
        clickSource: "Suggestion",
      }),
    ).toBe("/it-jobs?q=c%2B%2B&click_source=Suggestion&search_by_skill=true");
  });
});

describe("filterPopularTags autocomplete helper", () => {
  it("returns top popular tags up to limit when query is blank", () => {
    const result = filterPopularTags(SAMPLE_TAGS, "   ", 5);
    expect(result).toHaveLength(5);
    expect(result[0]?.name).toBe("TypeScript");
  });

  it("ranks exact match before prefix match across skills", () => {
    const result = filterPopularTags(SAMPLE_TAGS, "java", 5);
    expect(result.map((item) => item.name)).toEqual(["Java", "JavaScript"]);
  });

  it("matches C# via both symbol and csharp SEO slug, and matches Company items", () => {
    expect(filterPopularTags(SAMPLE_TAGS, "C#", 5)[0]?.name).toBe("C#");
    expect(filterPopularTags(SAMPLE_TAGS, "csharp", 5)[0]?.name).toBe("C#");

    const companyMatches = filterPopularTags(SAMPLE_TAGS, "fpt", 5);
    expect(companyMatches).toEqual([
      { name: "FPT Software", slug: "fpt-software", category: "Company" },
    ]);
  });

  it("returns empty array when nothing matches or input list is empty", () => {
    expect(filterPopularTags(SAMPLE_TAGS, "nonexistent-xyz", 8)).toEqual([]);
    expect(filterPopularTags([], "react", 8)).toEqual([]);
  });
});

describe("feedback validation & user helpers", () => {
  it("validates feedback payloads accurately in EN and VI", () => {
    expect(FEEDBACK_TOPICS).toEqual([
      "Bug Report",
      "Feature Request",
      "AI Accuracy",
      "General",
    ]);

    const ok = validateFeedbackInput({
      topic: "AI Accuracy",
      email: "khoa@careergapai.vn",
      rating: 5,
      detail: "Roadmap recommendations are spot on!",
    });
    expect(ok.valid).toBe(true);
    expect(ok.errors).toEqual({});

    const badEn = validateFeedbackInput(
      {
        topic: "",
        email: "invalid-email",
        rating: 0,
        detail: "hey",
      },
      "en",
    );
    expect(badEn.valid).toBe(false);
    expect(badEn.errors.topic).toBeTruthy();
    expect(badEn.errors.email).toContain("valid email");
    expect(badEn.errors.rating).toContain("1 and 5");
    expect(badEn.errors.detail).toContain("5 characters");

    const badVi = validateFeedbackInput(
      {
        topic: "General",
        email: "bad@",
        rating: 5,
        detail: "1234",
      },
      "vi",
    );
    expect(badVi.valid).toBe(false);
    expect(badVi.errors.email).toContain("email hợp lệ");
    expect(badVi.errors.detail).toContain("5 ký tự");
  });

  it("extracts user initials cleanly", () => {
    expect(getUserInitials("Nguyen Minh Khoa")).toBe("NK");
    expect(getUserInitials("Khoa")).toBe("KH");
    expect(getUserInitials("  ")).toBe("U");
    expect(getUserInitials(null)).toBe("U");
  });

  it("merges pending custom skill input on submit without case-insensitive duplicates", () => {
    expect(
      mergePendingCustomSkills(["React"], "Python, Docker, react"),
    ).toEqual(["React", "Python", "Docker"]);
    expect(mergePendingCustomSkills(["TypeScript"], "  ,  ")).toEqual([
      "TypeScript",
    ]);
    expect(mergePendingCustomSkills([], "GraphQL, Redis")).toEqual([
      "GraphQL",
      "Redis",
    ]);
  });
});

describe("shared UI component exports", () => {
  it("exports all shared layout and interactive components cleanly", () => {
    expect(typeof LanguageProvider).toBe("function");
    expect(typeof useLanguage).toBe("function");
    expect(typeof AnnouncementBanner).toBe("function");
    expect(typeof Navbar).toBe("function");
    expect(typeof HeroSearch).toBe("function");
    expect(typeof FeedbackWidget).toBe("function");
    expect(typeof Footer).toBe("function");

    expect(ANNOUNCEMENT_COPY.en.fullText).toBe(
      "NEW · AI Skill Gap Analyzer 2.0 is live — Upload your CV & get a personalized IT Roadmap!",
    );
    expect(ANNOUNCEMENT_COPY.vi.fullText).toBe(
      "MỚI · Ra mắt AI Phân tích Lỗ hổng Kỹ năng 2.0 — Tải CV & nhận Lộ trình học IT cá nhân hóa!",
    );
  });
});
