import { runAiEvaluation } from "../src/lib/ai-eval";

async function main() {
  const forceMock = process.argv.includes("--mock");
  const hasKey = Boolean(
    process.env.DEEPSEEK_API_KEY?.trim() ||
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.OPENAI_API_KEY?.trim(),
  );
  const mode = forceMock || !hasKey ? "mock" : "live";

  const summary = await runAiEvaluation({ mode });

  console.log(`\n=== CareerGap AI Evaluation (${summary.mode.toUpperCase()} mode) ===`);
  for (const row of summary.outcomes) {
    const status = row.passed ? "PASS" : "FAIL";
    const range = `[${row.expectedRange[0]}-${row.expectedRange[1]}]`;
    console.log(
      `[${status}] ${row.id.padEnd(32)} score=${String(row.matchScore).padStart(3)}% ${range.padEnd(9)} grounded=${row.grounded} (${row.latencyMs}ms)`,
    );
    if (!row.passed) {
      console.log(`       -> ${row.failures.join("; ")}`);
    }
  }

  console.log("\n--- Summary Metrics ---");
  console.log(`Pass Rate:              ${summary.passedCases}/${summary.totalCases} (${summary.passRate}%)`);
  console.log(`Evidence Grounding:     ${summary.evidenceGroundingRate}%`);
  console.log(`Score Calibration MAE:  ${summary.scoreCalibrationMae}`);
  console.log(`Avg Latency:            ${summary.avgLatencyMs}ms\n`);

  if (summary.passedCases < summary.totalCases) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Evaluation failed:", err);
  process.exit(1);
});
