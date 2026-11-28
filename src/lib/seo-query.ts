export interface JobSearchUrlParams {
  query?: string;
  city?: string;
  clickSource?: string;
  searchBySkill?: boolean;
}

export function formatSeoQuery(raw: string): string {
  const trimmed = raw.trim().toLowerCase();
  if (!trimmed) {
    return "";
  }

  if (trimmed === "c++") {
    return "c++";
  }

  const hasLeadingDotNet = trimmed.startsWith(".net");

  let normalized = trimmed
    .replace(/#/g, "sharp")
    .replace(/\++/g, "-")
    .replace(/[\s/|%]+/g, "-")
    .replace(/[^a-z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!hasLeadingDotNet) {
    normalized = normalized.replace(/^\.+/, "");
  }

  normalized = normalized
    .replace(/\.+$/, "")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  return normalized;
}

export function formatCitySlug(city?: string): string {
  if (!city) {
    return "";
  }

  const normalized = city
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (!normalized || normalized === "all" || normalized === "all-cities") {
    return "";
  }

  return normalized;
}

export function buildJobSearchUrl(params: JobSearchUrlParams): string {
  const searchParams = new URLSearchParams();

  if (params.query) {
    const formattedQuery = formatSeoQuery(params.query);
    if (formattedQuery) {
      searchParams.set("q", formattedQuery);
    }
  }

  if (params.city) {
    const citySlug = formatCitySlug(params.city);
    if (citySlug) {
      searchParams.set("city", citySlug);
    }
  }

  if (params.clickSource?.trim()) {
    searchParams.set("click_source", params.clickSource.trim());
  }

  if (params.searchBySkill === true) {
    searchParams.set("search_by_skill", "true");
  }

  const queryString = searchParams.toString();
  return queryString ? `/it-jobs?${queryString}` : "/it-jobs";
}
