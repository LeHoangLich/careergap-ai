"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, MapPin, Search, X } from "lucide-react";
import type { Locale } from "@/lib/i18n";
import {
  filterVietnamCities,
  getCityDisplayLabel,
} from "@/lib/vietnam-cities";

export interface CityComboboxProps {
  value: string;
  onChange: (nextValue: string) => void;
  locale: Locale;
  variant?: "form" | "hero";
  includeAllCities?: boolean;
  includeRemote?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  required?: boolean;
}

export function CityCombobox({
  value,
  onChange,
  locale,
  variant = "form",
  includeAllCities = false,
  includeRemote = false,
  placeholder,
  ariaLabel,
}: CityComboboxProps) {
  const isVi = locale === "vi";
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("keydown", handleKey);
    };
  }, [open]);

  useEffect(() => {
    if (open) {
      window.setTimeout(() => searchInputRef.current?.focus(), 0);
    } else {
      setSearch("");
    }
  }, [open]);

  const filteredCities = useMemo(() => filterVietnamCities(search), [search]);
  const popularCities = useMemo(
    () => filteredCities.filter((c) => c.popular),
    [filteredCities],
  );
  const otherCities = useMemo(
    () => filteredCities.filter((c) => !c.popular),
    [filteredCities],
  );

  const isHero = variant === "hero";
  const displayLabel = value
    ? getCityDisplayLabel(value, locale)
    : placeholder ??
      (isVi ? "-- Chọn tỉnh / thành phố --" : "-- Select province / city --");

  const selectValue = (next: string) => {
    onChange(next);
    setOpen(false);
  };

  const normalizedSearch = search.trim().toLowerCase();
  const showAllOption =
    includeAllCities &&
    (!normalizedSearch ||
      "all cities".includes(normalizedSearch) ||
      "tat ca".includes(normalizedSearch) ||
      "tất cả".includes(normalizedSearch));
  const showRemoteOption =
    includeRemote &&
    (!normalizedSearch ||
      "remote".includes(normalizedSearch) ||
      "tu xa".includes(normalizedSearch) ||
      "từ xa".includes(normalizedSearch));

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel ?? (isVi ? "Chọn thành phố" : "Select city")}
        className={
          isHero
            ? "flex h-12 w-full items-center justify-between rounded-xl border border-brand-800 bg-brand-800 pr-3 pl-10 text-left text-sm font-medium text-white transition-colors hover:bg-brand-800/90 focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-brand-900"
            : "mt-1 flex h-10 w-full items-center justify-between rounded-xl border border-line-strong bg-card px-3 text-left text-sm text-ink transition-colors hover:border-brand-700/50 focus:outline-none focus:ring-2 focus:ring-brand-700/20"
        }
      >
        {isHero && (
          <MapPin className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-accent-400" />
        )}
        <span
          className={`truncate ${
            !value && !isHero ? "text-muted" : ""
          }`}
        >
          {displayLabel}
        </span>
        <ChevronDown
          className={`ml-2 h-4 w-4 shrink-0 transition-transform ${
            open ? "rotate-180" : ""
          } ${isHero ? "text-white/70" : "text-muted"}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute left-0 z-50 mt-1.5 w-full min-w-[240px] overflow-hidden rounded-xl border border-line-strong bg-card text-ink shadow-xl"
        >
          {/* Search box */}
          <div className="flex items-center gap-2 border-b border-line bg-slate-50 px-3 py-2">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted" />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                isVi
                  ? "Tìm 63 tỉnh/thành (VD: Cần Thơ, HCM)..."
                  : "Search 63 provinces/cities..."
              }
              className="w-full bg-transparent text-xs text-ink placeholder:text-muted focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                className="rounded p-0.5 text-muted hover:text-ink"
                aria-label={isVi ? "Xóa tìm kiếm" : "Clear search"}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Options list */}
          <div className="max-h-64 overflow-y-auto py-1">
            {showAllOption && (
              <button
                type="button"
                role="option"
                aria-selected={value === "All Cities"}
                onClick={() => selectValue("All Cities")}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-brand-50 ${
                  value === "All Cities"
                    ? "bg-brand-50 text-brand-700"
                    : "text-ink"
                }`}
              >
                <span>{isVi ? "Tất cả thành phố" : "All Cities"}</span>
                {value === "All Cities" && <Check className="h-3.5 w-3.5" />}
              </button>
            )}

            {showRemoteOption && (
              <button
                type="button"
                role="option"
                aria-selected={value === "Remote"}
                onClick={() => selectValue("Remote")}
                className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-semibold transition-colors hover:bg-brand-50 ${
                  value === "Remote" ? "bg-brand-50 text-brand-700" : "text-ink"
                }`}
              >
                <span>{isVi ? "Remote (Làm việc từ xa)" : "Remote"}</span>
                {value === "Remote" && <Check className="h-3.5 w-3.5" />}
              </button>
            )}

            {popularCities.length > 0 && (
              <>
                <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                  {isVi ? "Thành phố phổ biến" : "Popular IT Hubs"}
                </div>
                {popularCities.map((city) => {
                  const selected = value === city.value;
                  return (
                    <button
                      key={city.slug}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => selectValue(city.value)}
                      className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs font-medium transition-colors hover:bg-brand-50 ${
                        selected
                          ? "bg-brand-50 font-bold text-brand-700"
                          : "text-ink"
                      }`}
                    >
                      <span>{isVi ? city.labelVi : city.labelEn}</span>
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </>
            )}

            {otherCities.length > 0 && (
              <>
                <div className="px-3 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                  {isVi ? "Tỉnh / Thành phố khác" : "Other Provinces & Cities"}
                </div>
                {otherCities.map((city) => {
                  const selected = value === city.value;
                  return (
                    <button
                      key={city.slug}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      onClick={() => selectValue(city.value)}
                      className={`flex w-full items-center justify-between px-3 py-1.5 text-left text-xs transition-colors hover:bg-brand-50 ${
                        selected
                          ? "bg-brand-50 font-bold text-brand-700"
                          : "text-body"
                      }`}
                    >
                      <span>{isVi ? city.labelVi : city.labelEn}</span>
                      {selected && <Check className="h-3.5 w-3.5" />}
                    </button>
                  );
                })}
              </>
            )}

            {!showAllOption &&
              !showRemoteOption &&
              popularCities.length === 0 &&
              otherCities.length === 0 && (
                <p className="px-3 py-4 text-center text-xs text-muted">
                  {isVi
                    ? "Không tìm thấy tỉnh/thành phù hợp."
                    : "No matching province or city."}
                </p>
              )}
          </div>
        </div>
      )}
    </div>
  );
}
