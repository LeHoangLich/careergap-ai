export const HOURS_PER_WEEK_OPTIONS = [5, 10, 20] as const;
export const TARGET_WEEKS_OPTIONS = [4, 8, 12] as const;
export const COMPANY_TYPE_OPTIONS = [
  "Product",
  "Outsourcing",
  "Startup",
  "Enterprise",
] as const;

export type HoursPerWeek = (typeof HOURS_PER_WEEK_OPTIONS)[number];
export type TargetWeeks = (typeof TARGET_WEEKS_OPTIONS)[number];
export type CompanyType = (typeof COMPANY_TYPE_OPTIONS)[number];

export interface RoadmapContext {
  hoursPerWeek: HoursPerWeek;
  targetWeeks: TargetWeeks;
  companyType: CompanyType;
}

export const DEFAULT_ROADMAP_CONTEXT: RoadmapContext = {
  hoursPerWeek: 10,
  targetWeeks: 8,
  companyType: "Product",
};

export function normalizeRoadmapContext(
  raw?: Partial<RoadmapContext> | null,
): RoadmapContext {
  const hoursPerWeek =
    raw?.hoursPerWeek !== undefined &&
    (HOURS_PER_WEEK_OPTIONS as readonly number[]).includes(raw.hoursPerWeek)
      ? (raw.hoursPerWeek as HoursPerWeek)
      : DEFAULT_ROADMAP_CONTEXT.hoursPerWeek;

  const targetWeeks =
    raw?.targetWeeks !== undefined &&
    (TARGET_WEEKS_OPTIONS as readonly number[]).includes(raw.targetWeeks)
      ? (raw.targetWeeks as TargetWeeks)
      : DEFAULT_ROADMAP_CONTEXT.targetWeeks;

  const companyType =
    raw?.companyType !== undefined &&
    (COMPANY_TYPE_OPTIONS as readonly string[]).includes(raw.companyType)
      ? (raw.companyType as CompanyType)
      : DEFAULT_ROADMAP_CONTEXT.companyType;

  return { hoursPerWeek, targetWeeks, companyType };
}

export function parseRoadmapContextJson(
  raw?: string | null,
): RoadmapContext | null {
  if (!raw || typeof raw !== "string" || !raw.trim()) {
    return null;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return null;
    }
    return normalizeRoadmapContext(parsed as Partial<RoadmapContext>);
  } catch {
    return null;
  }
}

export function getRoadmapBudgetHours(ctx: RoadmapContext): number {
  return ctx.hoursPerWeek * ctx.targetWeeks;
}

const COMPANY_FOCUS: Record<CompanyType, { en: string; vi: string }> = {
  Product: {
    en: "Emphasize deep product architecture, code quality, automated testing, observability, and long-term maintainability.",
    vi: "Tập trung vào kiến trúc sản phẩm sâu, chất lượng mã nguồn, kiểm thử tự động, observability và khả năng bảo trì dài hạn.",
  },
  Outsourcing: {
    en: "Emphasize client communication, fast delivery across varied tech stacks, clean documentation, and standardized workflows.",
    vi: "Tập trung vào giao tiếp khách hàng, triển khai nhanh trên nhiều tech stack, tài liệu rõ ràng và quy trình chuẩn hóa.",
  },
  Startup: {
    en: "Emphasize end-to-end ownership, rapid MVP iteration, pragmatic trade-offs, and shipping user-facing value quickly.",
    vi: "Tập trung vào làm chủ end-to-end, lặp nhanh MVP, đánh đổi thực tế và đưa giá trị tới người dùng nhanh chóng.",
  },
  Enterprise: {
    en: "Emphasize scalability, security compliance, CI/CD governance, system integration, and cross-team reliability.",
    vi: "Tập trung vào khả năng mở rộng, tuân thủ bảo mật, quản trị CI/CD, tích hợp hệ thống và độ tin cậy liên nhóm.",
  },
};

export function formatRoadmapContextForPrompt(
  ctx: RoadmapContext,
  locale: "en" | "vi",
): string {
  const totalBudgetHours = getRoadmapBudgetHours(ctx);
  const focus = COMPANY_FOCUS[ctx.companyType][locale];

  if (locale === "vi") {
    return [
      `Bối cảnh lộ trình: ${ctx.hoursPerWeek} giờ/tuần trong ${ctx.targetWeeks} tuần (tổng ngân sách: ${totalBudgetHours} giờ).`,
      `Loại hình công ty mục tiêu: ${ctx.companyType}. ${focus}`,
    ].join(" ");
  }

  return [
    `Roadmap context: ${ctx.hoursPerWeek} hours/week over ${ctx.targetWeeks} weeks (total budget: ${totalBudgetHours} hours).`,
    `Target company type: ${ctx.companyType}. ${focus}`,
  ].join(" ");
}

function reconcilePhaseWeeks<T extends { estimatedHours: number; phase?: string }>(
  milestones: T[],
  targetWeeks: TargetWeeks,
): T[] {
  const weekRangeRe = /\((?:Weeks?|Tuần)\s*(\d+)(?:\s*[-–—]\s*(\d+))?\)/i;
  const needsWeekSync = milestones.some((m) => {
    if (!m.phase) return false;
    const match = m.phase.match(weekRangeRe);
    if (!match) return false;
    const endWeek = Number.parseInt(match[2] ?? match[1], 10);
    return Number.isFinite(endWeek) && endWeek > targetWeeks;
  });

  if (!needsWeekSync) {
    return milestones;
  }

  const totalHours = milestones.reduce((sum, m) => sum + m.estimatedHours, 0);
  if (totalHours <= 0) {
    return milestones;
  }

  let cursorWeek = 1;
  return milestones.map((milestone, idx) => {
    if (!milestone.phase || !weekRangeRe.test(milestone.phase)) {
      return milestone;
    }

    const isLast = idx === milestones.length - 1;
    const isVi = /tuần|giai\s*đoạn/i.test(milestone.phase);
    const startWeek = Math.min(targetWeeks, cursorWeek);
    let endWeek: number;

    if (isLast) {
      endWeek = targetWeeks;
    } else {
      const remainingMilestones = milestones.length - idx - 1;
      const proportionalWeeks = Math.max(
        1,
        Math.round((milestone.estimatedHours / totalHours) * targetWeeks),
      );
      endWeek = Math.min(
        targetWeeks - Math.min(remainingMilestones, targetWeeks - startWeek),
        startWeek + proportionalWeeks - 1,
      );
      endWeek = Math.max(startWeek, endWeek);
    }

    cursorWeek = Math.min(targetWeeks, endWeek + 1);
    const weekLabel =
      startWeek === endWeek
        ? isVi
          ? `(Tuần ${startWeek})`
          : `(Week ${startWeek})`
        : isVi
          ? `(Tuần ${startWeek}-${endWeek})`
          : `(Weeks ${startWeek}-${endWeek})`;

    return {
      ...milestone,
      phase: milestone.phase.replace(weekRangeRe, weekLabel),
    };
  });
}

export function reconcileRoadmapToBudget<
  T extends { estimatedHours: number; phase?: string },
>(roadmap: T[], ctx: RoadmapContext): T[] {
  if (roadmap.length === 0) {
    return [];
  }

  const budget = getRoadmapBudgetHours(ctx);
  const normalized = roadmap.map((milestone) => ({
    ...milestone,
    estimatedHours: Math.max(
      1,
      Math.round(
        Number.isFinite(milestone.estimatedHours)
          ? milestone.estimatedHours
          : 1,
      ),
    ),
  }));

  const currentTotal = normalized.reduce(
    (sum, milestone) => sum + milestone.estimatedHours,
    0,
  );
  if (currentTotal <= budget) {
    return reconcilePhaseWeeks(normalized, ctx.targetWeeks);
  }

  const minPerMilestone = budget >= normalized.length * 2 ? 2 : 1;
  const scaled = normalized.map((milestone) => ({
    ...milestone,
    estimatedHours: Math.max(
      minPerMilestone,
      Math.round((milestone.estimatedHours / currentTotal) * budget),
    ),
  }));

  let scaledTotal = scaled.reduce(
    (sum, milestone) => sum + milestone.estimatedHours,
    0,
  );

  while (scaledTotal > budget) {
    let largestIdx = -1;
    let largestHours = minPerMilestone;

    for (let i = 0; i < scaled.length; i += 1) {
      if (scaled[i].estimatedHours > largestHours) {
        largestHours = scaled[i].estimatedHours;
        largestIdx = i;
      }
    }

    if (largestIdx === -1) {
      break;
    }

    scaled[largestIdx] = {
      ...scaled[largestIdx],
      estimatedHours: scaled[largestIdx].estimatedHours - 1,
    };
    scaledTotal -= 1;
  }

  return reconcilePhaseWeeks(scaled, ctx.targetWeeks);
}
