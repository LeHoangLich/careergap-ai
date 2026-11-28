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
      className={`relative border-b border-slate-800 bg-gradient-to-br from-slate-900 via-slate-900 to-indigo-950 text-white ${
        compact ? "py-6" : "py-12 sm:py-16"
      }`}
    >
      {/* Decorative glow kept inside its own overflow-hidden wrapper so autocomplete never clips */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div className="absolute -top-24 right-1/4 h-72 w-72 rounded-full bg-indigo-500/15 blur-3xl" />
        <div className="absolute -bottom-24 left-1/4 h-64 w-64 rounded-full bg-emerald-500/10 blur-3xl" />
      </div>

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {!compact && (
          <div className="mb-7 max-w-3xl">
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-4xl lg:text-[40px] lg:leading-tight">
              {typeof totalJobs === "number" && (
                <span className="text-emerald-400">{totalJobs} </span>
              )}
              {headlineText}
            </h1>
            <p className="mt-3 text-sm text-slate-300 sm:text-base">
              {t.hero.subtitle}
            </p>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          role="search"
          className="flex flex-col gap-2.5 rounded-2xl border border-slate-700/80 bg-slate-900/75 p-2.5 shadow-xl backdrop-blur-xs md:flex-row md:items-center"
        >
          {/* City Selector */}
          <div className="relative md:w-52">
            <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-indigo-400" />
            <select
              value={city}
              onChange={(event) =>
                setCity(normalizeCityOption(event.target.value))
              }
              aria-label={t.hero.allCities}
              className="h-12 w-full appearance-none rounded-xl border border-slate-700/70 bg-slate-800/90 pr-9 pl-10 text-sm font-medium text-white transition-colors focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            >
              {CITY_OPTIONS.map((option) => (
                <option
                  key={option}
                  value={option}
                  className="bg-slate-900 text-white"
                >
                  {option === "All Cities" ? t.hero.allCities : option}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
          </div>

          {/* Keyword Input + Lazy Autocomplete */}
          <div ref={searchBoxRef} className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" />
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
              className="h-12 w-full rounded-xl border border-slate-700/70 bg-white pr-10 pl-10 text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40"
            />
            {query.length > 0 && (
              <button
                type="button"
                onClick={handleClearQuery}
                aria-label={locale === "vi" ? "Xóa từ khóa" : "Clear search"}
                className="absolute top-1/2 right-3 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}

            {/* Autocomplete Dropdown */}
            {isDropdownOpen && (loadingTags || filteredSuggestions.length > 0) && (
              <div
                id="hero-search-autocomplete"
                role="listbox"
                className="absolute top-full right-0 left-0 z-50 mt-2 overflow-hidden rounded-xl border border-slate-200 bg-white py-1.5 text-slate-900 shadow-2xl"
              >
                {loadingTags && popularTags.length === 0 ? (
                  <div className="flex items-center gap-2 px-4 py-3 text-xs font-medium text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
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
                            ? "bg-indigo-50 text-indigo-950"
                            : "text-slate-800 hover:bg-slate-50"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          {isCompany ? (
                            <Building2 className="h-4 w-4 shrink-0 text-emerald-600" />
                          ) : (
                            <Code2 className="h-4 w-4 shrink-0 text-indigo-600" />
                          )}
                          <span className="truncate font-medium">
                            {item.name}
                          </span>
                        </span>
                        <span
                          className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                            isCompany
                              ? "bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/20"
                              : "bg-indigo-50 text-indigo-700 ring-1 ring-inset ring-indigo-600/20"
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
            className="inline-flex h-12 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-7 text-sm font-semibold text-white shadow-md transition-colors hover:bg-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-400"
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
          <span className="mr-1 text-xs font-medium text-slate-300 sm:text-sm">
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
              className="rounded-full border border-slate-700/80 bg-slate-800/60 px-3 py-1 text-xs font-medium text-slate-200 transition-all hover:border-emerald-400/60 hover:bg-slate-800 hover:text-emerald-300"
            >
              {tag}
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
