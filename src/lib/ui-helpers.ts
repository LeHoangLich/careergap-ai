import { HIDE_BANNER_COOKIE, LOCALE_COOKIE, type Locale } from "@/lib/i18n";
import { formatSeoQuery } from "@/lib/seo-query";

export const CITY_OPTIONS = [
  "All Cities",
  "Ho Chi Minh",
  "Ha Noi",
  "Da Nang",
  "Remote",
] as const;

export type CityOption = (typeof CITY_OPTIONS)[number];

export const TRENDING_TAGS = [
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
] as const;

export const FEEDBACK_TOPICS = [
  "Bug Report",
  "Feature Request",
  "AI Accuracy",
  "General",
] as const;

export type FeedbackTopic = (typeof FEEDBACK_TOPICS)[number];

export interface PopularTagOption {
  name: string;
  slug: string;
  category: "Skill and Title" | "Company";
}

export interface FeedbackFormInput {
  topic: string;
  email: string;
  rating: number;
  detail: string;
}

export interface FeedbackValidationErrors {
  topic?: string;
  email?: string;
  rating?: string;
  detail?: string;
}

export function readCookieValue(
  cookieHeader: string | undefined | null,
  cookieName: string,
): string | undefined {
  if (!cookieHeader || !cookieName) {
    return undefined;
  }

  for (const rawPart of cookieHeader.split(";")) {
    const part = rawPart.trim();
    if (!part) {
      continue;
    }

    const eqIndex = part.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

    const key = part.slice(0, eqIndex).trim();
    if (key !== cookieName) {
      continue;
    }

    const rawValue = part.slice(eqIndex + 1).trim();
    try {
      return decodeURIComponent(rawValue);
    } catch {
      return rawValue;
    }
  }

  return undefined;
}

export function buildLocaleCookieString(nextLocale: Locale): string {
  return (
    `${LOCALE_COOKIE}=` +
    (nextLocale === "vi" ? "true" : "false") +
    "; path=/; max-age=31536000; SameSite=Lax"
  );
}

export function getSecondsUntilEndOfDay(now: Date = new Date()): number {
  const endOfDay = new Date(now);
  endOfDay.setHours(23, 59, 59, 999);
  const diffSeconds = Math.floor((endOfDay.getTime() - now.getTime()) / 1000);
  return Math.max(diffSeconds, 1);
}

export function buildHideBannerCookieString(now: Date = new Date()): string {
  const maxAge = getSecondsUntilEndOfDay(now);
  return `${HIDE_BANNER_COOKIE}=true; path=/; max-age=${maxAge}; SameSite=Lax`;
}

export function normalizeCityOption(rawCity?: string | null): CityOption {
  if (!rawCity) {
    return "All Cities";
  }

  const slug = rawCity
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  switch (slug) {
    case "ho-chi-minh":
    case "hcm":
      return "Ho Chi Minh";
    case "ha-noi":
    case "hanoi":
      return "Ha Noi";
    case "da-nang":
    case "danang":
      return "Da Nang";
    case "remote":
      return "Remote";
    default:
      return "All Cities";
  }
}

export function filterPopularTags(
  items: PopularTagOption[],
  rawQuery: string,
  limit = 8,
): PopularTagOption[] {
  if (!Array.isArray(items) || items.length === 0 || limit <= 0) {
    return [];
  }

  const trimmed = rawQuery.trim().toLowerCase();
  if (!trimmed) {
    return items.slice(0, limit);
  }

  const seoQuery = formatSeoQuery(trimmed);

  const scored: Array<{ item: PopularTagOption; rank: number; index: number }> =
    [];

  items.forEach((item, index) => {
    const nameLower = item.name.toLowerCase();
    const slugLower = item.slug.toLowerCase();

    let rank = -1;
    if (nameLower === trimmed || (seoQuery && slugLower === seoQuery)) {
      rank = 0;
    } else if (
      nameLower.startsWith(trimmed) ||
      (seoQuery && slugLower.startsWith(seoQuery))
    ) {
      rank = 1;
    } else if (
      nameLower.includes(trimmed) ||
      slugLower.includes(trimmed) ||
      (seoQuery && slugLower.includes(seoQuery))
    ) {
      rank = 2;
    }

    if (rank !== -1) {
      scored.push({ item, rank, index });
    }
  });

  scored.sort((a, b) => a.rank - b.rank || a.index - b.index);
  return scored.slice(0, limit).map((entry) => entry.item);
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateFeedbackInput(
  input: FeedbackFormInput,
  locale: Locale = "en",
): { valid: boolean; errors: FeedbackValidationErrors } {
  const errors: FeedbackValidationErrors = {};
  const isVi = locale === "vi";

  if (!input.topic || input.topic.trim().length === 0) {
    errors.topic = isVi
      ? "Vui lòng chọn chủ đề góp ý."
      : "Please select a feedback topic.";
  }

  const trimmedEmail = input.email.trim();
  if (!trimmedEmail || !EMAIL_PATTERN.test(trimmedEmail)) {
    errors.email = isVi
      ? "Vui lòng nhập địa chỉ email hợp lệ."
      : "Please provide a valid email address.";
  }

  if (
    !Number.isInteger(input.rating) ||
    input.rating < 1 ||
    input.rating > 5
  ) {
    errors.rating = isVi
      ? "Vui lòng chọn mức đánh giá từ 1 đến 5 sao."
      : "Please select a star rating between 1 and 5.";
  }

  const trimmedDetail = input.detail.trim();
  if (trimmedDetail.length < 5) {
    errors.detail = isVi
      ? "Nội dung góp ý cần tối thiểu 5 ký tự."
      : "Feedback detail must be at least 5 characters.";
  } else if (trimmedDetail.length > 1000) {
    errors.detail = isVi
      ? "Nội dung góp ý không được vượt quá 1000 ký tự."
      : "Feedback detail must not exceed 1000 characters.";
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

export function getUserInitials(name?: string | null): string {
  if (!name) {
    return "U";
  }

  const parts = name
    .trim()
    .split(/\s+/)
    .filter((part) => part.length > 0);

  if (parts.length === 0) {
    return "U";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  const first = parts[0][0] ?? "";
  const last = parts[parts.length - 1][0] ?? "";
  return `${first}${last}`.toUpperCase();
}

export function mergePendingCustomSkills(
  currentSkills: string[],
  pendingInput: string,
): string[] {
  const merged: string[] = [];
  const seen = new Set<string>();

  for (const skill of currentSkills) {
    const trimmed = skill.trim();
    if (!trimmed) continue;
    const lower = trimmed.toLowerCase();
    if (!seen.has(lower)) {
      seen.add(lower);
      merged.push(trimmed);
    }
  }

  if (typeof pendingInput === "string" && pendingInput.trim().length > 0) {
    const parts = pendingInput
      .split(",")
      .map((part) => part.trim())
      .filter(Boolean);

    for (const skill of parts) {
      const lower = skill.toLowerCase();
      if (!seen.has(lower)) {
        seen.add(lower);
        merged.push(skill);
      }
    }
  }

  return merged;
}
