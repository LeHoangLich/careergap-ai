import { sanitizeResourceUrl, type RoadmapMilestone } from "@/lib/gap-analyzer";

export interface ExportableAnalysis {
  targetRole: string;
  matchScore: number;
  matchedSkills: string[];
  weakSkills: string[];
  missingSkills: string[];
  summary: string;
  roadmap: RoadmapMilestone[];
  provider: string;
  createdAt: string | Date;
  job?: {
    title: string;
    company: { name: string };
  } | null;
}

export function buildExportFilename(targetRole: string): string {
  const slug = targetRole
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `careergap-${slug || "report"}.md`;
}

export function formatAnalysisMarkdown(
  analysis: ExportableAnalysis,
  completedActions: string[],
  locale: "en" | "vi" = "en",
): string {
  const isVi = locale === "vi";
  const completedSet = new Set(completedActions);

  let totalActions = 0;
  let doneActions = 0;
  analysis.roadmap.forEach((milestone, idx) => {
    milestone.actionItems.forEach((_, actionIdx) => {
      totalActions += 1;
      if (completedSet.has(`${idx}-${actionIdx}`)) {
        doneActions += 1;
      }
    });
  });

  const dateValue =
    typeof analysis.createdAt === "string"
      ? analysis.createdAt.slice(0, 10)
      : analysis.createdAt.toISOString().slice(0, 10);

  const lines: string[] = [
    `# ${isVi ? "Báo cáo CareerGap AI" : "CareerGap AI Report"} — ${analysis.targetRole}`,
    "",
  ];

  if (analysis.job?.company?.name) {
    lines.push(
      `- **${isVi ? "Công ty" : "Company"}:** ${analysis.job.company.name}`,
    );
  }
  lines.push(
    `- **${isVi ? "Độ phù hợp" : "Match Score"}:** ${analysis.matchScore}%`,
    `- **AI Engine:** ${analysis.provider}`,
    `- **${isVi ? "Ngày phân tích" : "Date"}:** ${dateValue}`,
    `- **${isVi ? "Tiến độ lộ trình" : "Roadmap Progress"}:** ${doneActions}/${totalActions}`,
    "",
    `## ${isVi ? "Tóm tắt Đánh giá" : "Executive Summary"}`,
    "",
    analysis.summary,
    "",
    `## ${isVi ? "Ma trận Kỹ năng" : "Skill Gap Matrix"}`,
    "",
    `- **${isVi ? "Kỹ năng Đáp ứng" : "Matched Skills"}:** ${
      analysis.matchedSkills.length > 0
        ? analysis.matchedSkills.join(", ")
        : isVi
          ? "Chưa có"
          : "None"
    }`,
    `- **${isVi ? "Kỹ năng Cần củng cố" : "Weak / Needs Depth"}:** ${
      analysis.weakSkills.length > 0
        ? analysis.weakSkills.join(", ")
        : isVi
          ? "Không có"
          : "None"
    }`,
    `- **${isVi ? "Kỹ năng Còn thiếu" : "Missing Skills"}:** ${
      analysis.missingSkills.length > 0
        ? analysis.missingSkills.join(", ")
        : isVi
          ? "Không có"
          : "None"
    }`,
    "",
    `## ${isVi ? "Lộ trình Học tập Cá nhân hóa" : "Personalized Learning Roadmap"}`,
    "",
  );

  analysis.roadmap.forEach((milestone, idx) => {
    lines.push(
      `### ${idx + 1}. ${milestone.phase}: ${milestone.title}`,
      `- **${isVi ? "Ưu tiên" : "Priority"}:** ${milestone.priority} | **${
        isVi ? "Thời lượng ước tính" : "Estimated Hours"
      }:** ${milestone.estimatedHours}h`,
    );
    if (milestone.skillsCovered.length > 0) {
      lines.push(
        `- **${isVi ? "Kỹ năng" : "Skills"}:** ${milestone.skillsCovered.join(", ")}`,
      );
    }
    lines.push("");

    milestone.actionItems.forEach((item, actionIdx) => {
      const checked = completedSet.has(`${idx}-${actionIdx}`) ? "x" : " ";
      lines.push(`- [${checked}] ${item}`);
    });

    if (milestone.resources.length > 0) {
      lines.push(
        "",
        `**${isVi ? "Tài liệu đề xuất" : "Recommended Resources"}:**`,
      );
      milestone.resources.forEach((res) => {
        lines.push(
          `- [${res.title}](${sanitizeResourceUrl(res.url)}) (${res.type})`,
        );
      });
    }
    lines.push("");
  });

  return lines.join("\n").trimEnd() + "\n";
}
