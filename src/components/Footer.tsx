"use client";

import React from "react";
import Link from "next/link";
import { Cpu, Mail, MapPin, Sparkles } from "lucide-react";
import { useLanguage } from "@/components/LanguageProvider";

const VIETNAM_IT_HUBS = [
  {
    city: "Ho Chi Minh",
    detailEn: "District 1 & Thu Duc Tech Hub · hcm@careergapai.vn",
    detailVi: "Quận 1 & Khu Công nghệ cao Thủ Đức · hcm@careergapai.vn",
    href: "/it-jobs?city=ho-chi-minh",
  },
  {
    city: "Ha Noi",
    detailEn: "Cau Giay & Ba Dinh IT Corridor · hanoi@careergapai.vn",
    detailVi: "Cầu Giấy & Ba Đình · hanoi@careergapai.vn",
    href: "/it-jobs?city=ha-noi",
  },
  {
    city: "Da Nang",
    detailEn: "Hai Chau Software Park · danang@careergapai.vn",
    detailVi: "Công viên Phần mềm Hải Châu · danang@careergapai.vn",
    href: "/it-jobs?city=da-nang",
  },
] as const;

export function Footer() {
  const { locale, t } = useLanguage();
  const isVi = locale === "vi";

  const columns = [
    {
      title: isVi ? "Dành cho Ứng viên" : "For Candidates",
      links: [
        { label: t.nav.jobs, href: "/it-jobs" },
        { label: t.nav.companies, href: "/companies" },
        {
          label: isVi ? "Việc làm Remote" : "Remote IT Jobs",
          href: "/it-jobs?city=remote",
        },
        { label: t.nav.blog, href: "/blog" },
      ],
    },
    {
      title: isVi ? "Công cụ AI" : "AI Tools",
      links: [
        { label: t.nav.careerGap, href: "/career-gap" },
        {
          label: isVi ? "Phân tích CV thông minh" : "CV Skill Gap Analyzer",
          href: "/career-gap",
        },
        {
          label: isVi ? "Lộ trình Học tập IT" : "Personalized IT Roadmap",
          href: "/career-gap",
        },
        {
          label: isVi ? "Xu hướng Kỹ năng AI" : "Trending AI & Cloud Jobs",
          href: "/it-jobs?q=ai&search_by_skill=true",
        },
      ],
    },
    {
      title: isVi ? "Về Dự án" : "About Project",
      links: [
        {
          label: "CareerGap AI v2.0",
          href: "/",
        },
        {
          label: isVi ? "Nhà tuyển dụng Hàng đầu" : "Top Tech Employers",
          href: "/companies",
        },
        {
          label: isVi ? "Cẩm nang Sự nghiệp IT" : "Developer Career Insights",
          href: "/blog",
        },
      ],
    },
  ];

  return (
    <footer className="border-t border-slate-800 bg-[#0F172A] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Brand + Vietnam IT Hub Contacts */}
          <div className="lg:col-span-5">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <span className="relative flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-600 to-indigo-500 ring-1 ring-white/15">
                <Cpu className="h-4.5 w-4.5 text-white" />
                <Sparkles className="absolute -top-1 -right-1 h-3.5 w-3.5 text-emerald-400" />
              </span>
              <span className="flex items-center gap-1.5">
                <span className="text-lg font-bold tracking-tight text-white">
                  CareerGap
                </span>
                <span className="rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-xs font-bold uppercase tracking-wider text-emerald-400 ring-1 ring-inset ring-emerald-500/40">
                  AI
                </span>
              </span>
            </Link>

            <p className="mt-4 max-w-md text-sm leading-relaxed text-slate-400">
              {isVi
                ? "Nền tảng kết nối việc làm IT chất lượng cao kết hợp AI phân tích khoảng cách kỹ năng và xây dựng lộ trình phát triển sự nghiệp cho lập trình viên Việt Nam."
                : "Vietnam's intelligent IT career platform combining curated developer roles with AI-driven CV skill gap analysis and personalized learning roadmaps."}
            </p>

            {/* Vietnam IT Hubs */}
            <div className="mt-6 space-y-2.5">
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                {isVi ? "Trung tâm Công nghệ Việt Nam" : "Vietnam IT Hubs"}
              </p>
              {VIETNAM_IT_HUBS.map((hub) => (
                <div
                  key={hub.city}
                  className="flex items-start gap-2 text-xs text-slate-400"
                >
                  <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <div>
                    <Link
                      href={hub.href}
                      className="font-semibold text-slate-200 transition-colors hover:text-emerald-400"
                    >
                      {hub.city}
                    </Link>
                    <span className="mx-1.5 text-slate-600">·</span>
                    <span>{isVi ? hub.detailVi : hub.detailEn}</span>
                  </div>
                </div>
              ))}
              <div className="flex items-center gap-2 pt-1 text-xs text-slate-400">
                <Mail className="h-3.5 w-3.5 shrink-0 text-indigo-400" />
                <span>contact@careergapai.vn</span>
              </div>
            </div>
          </div>

          {/* 3 Link Columns */}
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-3 lg:col-span-7">
            {columns.map((column) => (
              <div key={column.title}>
                <h3 className="text-sm font-semibold tracking-wide text-white">
                  {column.title}
                </h3>
                <ul className="mt-4 space-y-2.5">
                  {column.links.map((link) => (
                    <li key={`${column.title}-${link.label}`}>
                      <Link
                        href={link.href}
                        className="text-sm text-slate-400 transition-colors hover:text-emerald-400"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Copyright Notice */}
        <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-slate-800/90 pt-6 text-xs text-slate-500 sm:flex-row">
          <p>
            © {new Date().getFullYear()} CareerGap AI.{" "}
            {isVi
              ? "Bảo lưu mọi quyền."
              : "All rights reserved."}
          </p>
          <p className="text-slate-400">
            Ho Chi Minh · Ha Noi · Da Nang
          </p>
        </div>
      </div>
    </footer>
  );
}
