const BANNED_JOB_KEYWORDS = [
  "đặt cọc",
  "thu phí",
  "việc nhẹ lương cao",
  "chuyển khoản trước",
  "nộp tiền",
  "deposit required",
  "upfront fee",
  "easy money",
] as const;

/**
 * Detects scam or banned job-board phrases in text (case-insensitive, deduplicated).
 */
export function detectFlaggedKeywords(text: string): string[] {
  const normalized = text.toLowerCase();
  const matched = new Set<string>();
  for (const keyword of BANNED_JOB_KEYWORDS) {
    if (normalized.includes(keyword)) {
      matched.add(keyword);
    }
  }
  return Array.from(matched);
}
