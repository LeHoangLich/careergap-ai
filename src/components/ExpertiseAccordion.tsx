"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  ChevronDown,
  Cloud,
  Code2,
  Cpu,
  Layers,
  ShieldCheck,
  Smartphone,
} from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";
import { EXPERTISE_CATEGORIES } from "@/lib/job-filters";
import { buildJobSearchUrl } from "@/lib/seo-query";

const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  "web-app": Code2,
  "data-ai": Cpu,
  "cloud-devops": Cloud,
  "mobile-design": Smartphone,
  "enterprise-embedded": Layers,
  "security-qa": ShieldCheck,
};

export function ExpertiseAccordion() {
  const { locale, t } = useLanguage();
  const isVi = locale === "vi";

  const [openIds, setOpenIds] = useState<string[]>([
    EXPERTISE_CATEGORIES[0]?.id ?? "web-app",
    EXPERTISE_CATEGORIES[1]?.id ?? "data-ai",
  ]);

  const allExpanded = openIds.length === EXPERTISE_CATEGORIES.length;

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleAll = () => {
    if (allExpanded) {
      setOpenIds([]);
    } else {
      setOpenIds(EXPERTISE_CATEGORIES.map((item) => item.id));
    }
  };

  return (
    <section
      aria-labelledby="expertise-heading"
      className="border-t border-slate-200/80 bg-white py-14 sm:py-16"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <span className="inline-flex items-center rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-700 ring-1 ring-inset ring-indigo-600/15">
              {isVi ? "Danh mục Chuyên môn IT" : "IT Expertise Directory"}
            </span>
            <h2
              id="expertise-heading"
              className="mt-2.5 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl"
            >
              {t.sections.expertiseTitle}
            </h2>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-600">
              {isVi
                ? "Khám phá nhanh việc làm theo từng nhóm kỹ năng cốt lõi và kiểm tra mức độ phù hợp CV của bạn với AI."
                : "Explore developer roles grouped by technical domain and jump straight into skill-filtered searches."}
            </p>
          </div>

          <button
            type="button"
            onClick={toggleAll}
            className="inline-flex self-start rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 sm:self-auto"
          >
            {allExpanded
              ? isVi
                ? "Thu gọn tất cả"
                : "Collapse all"
              : isVi
                ? "Mở rộng tất cả"
                : "Expand all"}
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2">
          {EXPERTISE_CATEGORIES.map((category) => {
            const isOpen = openIds.includes(category.id);
            const Icon = CATEGORY_ICONS[category.id] ?? Code2;
            const title = isVi ? category.titleVi : category.titleEn;
            const description = isVi
              ? category.descriptionVi
              : category.descriptionEn;
            const panelId = `expertise-panel-${category.id}`;

            return (
              <div
                key={category.id}
                className={`rounded-2xl border transition-all ${
                  isOpen
                    ? "border-indigo-200 bg-slate-50/70 shadow-xs"
                    : "border-slate-200 bg-white hover:border-slate-300"
                }`}
              >
                <button
                  type="button"
                  onClick={() => toggleItem(category.id)}
                  aria-expanded={isOpen}
                  aria-controls={panelId}
                  className="flex w-full items-center justify-between gap-3 px-5 py-4 text-left"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                        isOpen
                          ? "bg-indigo-600 text-white shadow-xs"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-bold text-slate-900 sm:text-base">
                        {title}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {category.skills.length}{" "}
                        {isVi ? "kỹ năng trọng tâm" : "core skills"}
                      </p>
                    </div>
                  </div>
                  <ChevronDown
                    className={`h-5 w-5 shrink-0 text-slate-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-indigo-600" : ""
                    }`}
                  />
                </button>

                {isOpen && (
                  <div
                    id={panelId}
                    className="border-t border-slate-200/80 px-5 pt-3.5 pb-5"
                  >
                    <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                      {description}
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-2">
                      {category.skills.map((skill) => (
                        <Link
                          key={`${category.id}-${skill}`}
                          href={buildJobSearchUrl({
                            query: skill,
                            searchBySkill: true,
                          })}
                          className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 shadow-2xs transition-all hover:border-indigo-400 hover:bg-indigo-50 hover:text-indigo-700"
                        >
                          {skill}
                        </Link>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
