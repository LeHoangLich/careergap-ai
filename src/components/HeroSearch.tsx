"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Building2,
  ChevronDown,
  Code2,
  Loader2,
  MapPin,
  Search,
  X,
} from "lucide-react";
import { buildJobSearchUrl } from "@/lib/seo-query";
import {
  CITY_OPTIONS,
  filterPopularTags,
  normalizeCityOption,
  TRENDING_TAGS,
  type CityOption,
  type PopularTagOption,
} from "@/lib/ui-helpers";
import { useLanguage } from "@/components/LanguageProvider";

export interface HeroSearchProps {
  totalJobs?: number;
  initialQuery?: string;
  initialCity?: string;
  compact?: boolean;
}

export function HeroSearch({
  totalJobs,
  initialQuery = "",
  initialCity,
  compact = false,
}: HeroSearchProps) {
  const { locale, t } = useLanguage();
  const router = useRouter();

  const [query, setQuery] = useState<string>(initialQuery);
  const [city, setCity] = useState<CityOption>(() =>
    normalizeCityOption(initialCity),
  );
  const [popularTags, setPopularTags] = useState<PopularTagOption[]>([]);
  const [loadingTags, setLoadingTags] = useState<boolean>(false);
  const [isDropdownOpen, setIsDropdownOpen] = useState<boolean>(false);
  const [activeIndex, setActiveIndex] = useState<number>(-1);

  const hasFetchedRef = useRef<boolean>(false);
  const searchBoxRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  useEffect(() => {
    setCity(normalizeCityOption(initialCity));
  }, [initialCity]);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
        setActiveIndex(-1);
      }
    };

    document.addEventListener("mousedown", handleOutsideClick);
    return () => {
      document.removeEventListener("mousedown", handleOutsideClick);
    };
  }, []);

  const ensurePopularTagsLoaded = async () => {
    if (hasFetchedRef.current) {
      return;
    }
    hasFetchedRef.current = true;
    setLoadingTags(true);

    try {
      const response = await fetch("/api/v1/tags/populars");
      if (!response.ok) {
        hasFetchedRef.current = false;
        return;
      }
      const data = (await response.json()) as PopularTagOption[];
      if (Array.isArray(data)) {
        setPopularTags(data);
      }
    } catch {
      hasFetchedRef.current = false;
    } finally {
      setLoadingTags(false);
    }
  };

  const filteredSuggestions = filterPopularTags(popularTags, query, 8);

  const handleInputFocus = () => {
    setIsDropdownOpen(true);
    void ensurePopularTagsLoaded();
  };

  const navigateSearch = (nextQuery: string, nextCity: CityOption) => {
    setIsDropdownOpen(false);
    setActiveIndex(-1);
    router.push(
      buildJobSearchUrl({
        query: nextQuery,
        city: nextCity,
      }),
    );
  };

  const handleSelectSuggestion = (item: PopularTagOption) => {
    setQuery(item.name);
    navigateSearch(item.name, city);
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      isDropdownOpen &&
      activeIndex >= 0 &&
      activeIndex < filteredSuggestions.length
    ) {
      handleSelectSuggestion(filteredSuggestions[activeIndex]);
      return;
    }
    navigateSearch(query, city);
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      setIsDropdownOpen(false);
      setActiveIndex(-1);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (!isDropdownOpen) {
        setIsDropdownOpen(true);
        void ensurePopularTagsLoaded();
        return;
      }
      if (filteredSuggestions.length > 0) {
        setActiveIndex((prev) =>
          prev < filteredSuggestions.length - 1 ? prev + 1 : 0,
        );
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filteredSuggestions.length > 0) {
        setActiveIndex((prev) =>
          prev > 0 ? prev - 1 : filteredSuggestions.length - 1,
        );
      }
    }
  };

  const handleClearQuery = () => {
    setQuery("");
    setActiveIndex(-1);
    setIsDropdownOpen(true);
    inputRef.current?.focus();
  };

  const headlineText =
    locale === "vi"
      ? "Việc làm IT & Lộ trình Sự nghiệp AI cho Developer"
      : "IT Jobs & AI Career Paths For Developers";

  return (
    <section
      className={`relative border-b border-brand-800 bg-brand-700 text-white ${
        compact ? "py-6" : "py-12 sm:py-16"
      }`}
    >
      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {!compact && (
          <div className="mb-7 max-w-3xl">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl lg:text-[40px] lg:leading-tight">
              {typeof totalJobs === "number" && (
                <span className="text-accent-400">{totalJobs} </span>
              )}
              {headlineText}
            </h1>
            <p className="mt-3 text-sm text-white/80 sm:text-base">
              {t.hero.subtitle}
            </p>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          role="search"
          className="flex flex-col gap-2.5 rounded-2xl border border-brand-800 bg-brand-900 p-2.5 shadow-xl md:flex-row md:items-center"
        >
          {/* City Selector */}
          <div className="relative md:w-52">
            <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-accent-400" />
            <select
              value={city}
              onChange={(event) =>
                setCity(normalizeCityOption(event.target.value))
              }
              aria-label={t.hero.allCities}
              className="h-12 w-full appearance-none rounded-xl border border-brand-800 bg-brand-800 pr-9 pl-10 text-sm font-medium text-white transition-colors focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-900"
            >
              {CITY_OPTIONS.map((option) => (
                <option
                  key={option}
                  value={option}
                  className="bg-brand-900 text-white"
                >
                  {option === "All Cities" ? t.hero.allCities : option}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-white/70" />
          </div>

          {/* Keyword Input + Lazy Autocomplete */}
          <div ref={searchBoxRef} className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-muted" />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onFocus={handleInputFocus}
              onChange={(event) => {
                setQuery(event.target.value);
                setActiveIndex(-1);
                if (!isDropdownOpen) {
                  setIsDropdownOpen(true);
                }
                void ensurePopularTagsLoaded();
              }}
              onKeyDown={handleKeyDown}
              placeholder={t.hero.searchPlaceholder}
              role="combobox"
              aria-expanded={isDropdownOpen}
              aria-autocomplete="list"
              aria-controls="hero-search-autocomplete"
              className="h-12 w-full rounded-xl border border-brand-800 bg-card pr-10 pl-10 text-sm font-medium text-ink placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-900"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={handleClearQuery}
                aria-label={locale === "vi" ? "Xóa từ khóa" : "Clear search"}
                className="absolute top-1/2 right-3 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-muted transition-colors hover:bg-chip hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {isDropdownOpen && (loadingTags || filteredSuggestions.length > 0) && (
              <div
                id="hero-search-autocomplete"
                role="listbox"
                className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-xl border border-line bg-card py-1.5 text-ink shadow-2xl"
              >
                {loadingTags && popularTags.length === 0 ? (
                  <div className="flex items-center gap-2 px-4 py-3 text-xs font-medium text-muted">
                    <Loader2 className="h-4 w-4 animate-spin text-brand-700" />
                    <span>
                      {locale === "vi"
                        ? "Đang tải gợi ý phổ biến..."
                        : "Loading popular skills & companies..."}
                    </span>
                  </div>
                ) : (
                  filteredSuggestions.map((item, index) => {
                    const isSelected = index === activeIndex;
                    const isCompany = item.category === "Company";

                    return (
                      <button
                        key={`${item.category}-${item.slug}-${item.name}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseDown={(event) => event.preventDefault()}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={() => handleSelectSuggestion(item)}
                        className={`flex w-full items-center justify-between gap-3 px-4 py-2.5 text-left text-sm transition-colors ${
                          isSelected
                            ? "bg-brand-50 text-brand-900"
                            : "text-ink-2 hover:bg-surface"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {isCompany ? (
                            <Building2 className="h-4 w-4 shrink-0 text-success" />
                          ) : (
                            <Code2 className="h-4 w-4 shrink-0 text-brand-700" />
                          )}
                          <span className="truncate font-medium">
                            {item.name}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isCompany
                              ? "bg-success-soft text-success ring-1 ring-inset ring-success/20"
                              : "bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-700/20"
                          }`}
                        >
                          {item.category}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          {/* Search Submit Button */}
          <button
            type="submit"
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-accent-500 px-7 text-sm font-semibold text-brand-950 shadow-md transition-colors hover:bg-accent-400 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-900"
          >
            <Search className="h-4 w-4" />
            <span>{t.hero.searchBtn}</span>
          </button>
        </form>

        {/* Trending Skill Suggestions */}
        <div
          className={`flex flex-wrap items-center gap-2 ${
            compact ? "mt-3.5" : "mt-5"
          }`}
        >
          <span className="mr-1 text-xs font-medium text-white/80 sm:text-sm">
            {t.hero.trendingLabel}
          </span>
          {TRENDING_TAGS.map((tag) => (
            <Link
              key={tag}
              href={buildJobSearchUrl({
                query: tag,
                searchBySkill: true,
                clickSource: "Suggestion",
              })}
              className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-white transition-all hover:bg-white/20"
            >
              {tag}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
