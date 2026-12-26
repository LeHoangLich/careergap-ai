import { describe, expect, it, vi } from "vitest";
import { generateObject } from "ai";
import { POST as parseJdFilePost } from "@/app/api/recruiter/parse-jd-file/route";
import { extractCvFromFile } from "@/lib/cv-file-extractor";
import {
  isCareerGapJdTemplate,
  parseFreeformJdStrict,
  parseJdFileTextStrict,
} from "@/lib/jd-parser";
import { buildJdTemplateDocxBuffer } from "@/lib/jd-template-docx";
import { withAiEnv } from "./helpers/env";

vi.mock("ai", async (importOriginal) => {
  const actual = await importOriginal<typeof import("ai")>();
  return {
    ...actual,
    generateObject: vi.fn(actual.generateObject),
  };
});

describe("JD Template .docx round-trip & strict no-hallucination parser", () => {
  it("extracts filled fields accurately from official .docx template and leaves blank/placeholder fields null", async () => {
    const buffer = await buildJdTemplateDocxBuffer({
      values: {
        title: "Fresher Full-Stack Web Developer",
        city: "Ho Chi Minh",
        workMode: "Hybrid",
        level: "Fresher",
        // Leave salaryMin & salaryMax intentionally blank
        salaryMin: "",
        salaryMax: "",
        mustHaveSkills: "TypeScript, React, Node.js, PostgreSQL",
        niceToHaveSkills: "Docker, AWS",
        summary: "Join our web product team building SaaS tools.",
        description: "Build frontend interfaces and backend REST APIs.",
        requirements: "- Final year IT student or fresh graduate\n- Good Git workflow",
        // Leave benefits untouched (will keep <<placeholder>>)
      },
    });

    const extracted = await extractCvFromFile({
      bytes: new Uint8Array(buffer),
      fileName: "CareerGap_JD_Template.docx",
      mimeType:
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });

    expect(extracted.format).toBe("docx");
    expect(isCareerGapJdTemplate(extracted.text)).toBe(true);

    const parsed = await parseJdFileTextStrict(extracted.text, "vi");

    expect(parsed.mode).toBe("template");
    expect(parsed.provider).toBe("template");
    expect(parsed.title).toBe("Fresher Full-Stack Web Developer");
    expect(parsed.city).toBe("Ho Chi Minh");
    expect(parsed.workMode).toBe("Hybrid");
    expect(parsed.level).toBe("Fresher");
    expect(parsed.salaryMin).toBeNull();
    expect(parsed.salaryMax).toBeNull();
    expect(parsed.benefits).toEqual([]);
    expect(parsed.mustHaveSkills).toEqual([
      "TypeScript",
      "React",
      "Node.js",
      "PostgreSQL",
    ]);
    expect(parsed.niceToHaveSkills).toEqual(["Docker", "AWS"]);
    expect(parsed.requirements).toEqual([
      "Final year IT student or fresh graduate",
      "Good Git workflow",
    ]);
    expect(parsed.missingFields).toEqual(
      expect.arrayContaining(["salaryMin", "salaryMax", "benefits"]),
    );
    expect(parsed.extractedFields).toEqual(
      expect.arrayContaining([
        "title",
        "city",
        "workMode",
        "level",
        "skills",
        "summary",
        "description",
        "requirements",
      ]),
    );
  });

  it("does not fabricate salary, city, or benefits for free-form JDs when omitted (mock mode)", async () => {
    const rawJd = `
      Backend Go Engineer
      We need a developer to maintain internal microservices in Go, PostgreSQL, and Docker.
      Requirements:
      - Experience with Go and SQL databases
    `;

    const parsed = await withAiEnv(
      { DEEPSEEK_API_KEY: "", GEMINI_API_KEY: "", OPENAI_API_KEY: "" },
      () => parseFreeformJdStrict(rawJd, "en"),
    );

    expect(parsed.mode).toBe("mock_freeform");
    expect(parsed.title).toBe("Backend Go Engineer");
    expect(parsed.salaryMin).toBeNull();
    expect(parsed.salaryMax).toBeNull();
    expect(parsed.city).toBeNull();
    expect(parsed.workMode).toBeNull();
    expect(parsed.benefits).toEqual([]);
    expect(parsed.missingFields).toEqual(
      expect.arrayContaining(["salaryMin", "salaryMax", "city", "workMode", "benefits"]),
    );
  });

  it("strips LLM-hallucinated salary numbers when the source JD contains no salary mention", async () => {
    vi.mocked(generateObject).mockResolvedValueOnce({
      object: {
        title: "Junior Frontend Developer",
        city: "Ha Noi",
        workMode: null,
        level: "Junior",
        // Simulated LLM hallucination despite no salary in JD text
        salaryMin: 1500,
        salaryMax: 2800,
        mustHaveSkills: ["React", "TypeScript"],
        niceToHaveSkills: [],
        summary: null,
        description: "Build web UI components.",
        requirements: ["Solid React fundamentals"],
        benefits: [],
      },
      usage: { promptTokens: 100, completionTokens: 80, totalTokens: 180 },
    } as never);

    const rawJd = `
      Junior Frontend Developer - Ha Noi
      Build web UI components with React and TypeScript.
      Requirements: Solid React fundamentals.
    `;

    const parsed = await withAiEnv(
      { DEEPSEEK_API_KEY: "test-key", GEMINI_API_KEY: "", OPENAI_API_KEY: "" },
      () => parseFreeformJdStrict(rawJd, "vi"),
    );

    expect(parsed.mode).toBe("ai_freeform");
    expect(parsed.title).toBe("Junior Frontend Developer");
    expect(parsed.city).toBe("Ha Noi");
    expect(parsed.level).toBe("Junior");
    // Hallucinated salaries stripped because no salary mention exists in source JD
    expect(parsed.salaryMin).toBeNull();
    expect(parsed.salaryMax).toBeNull();
    expect(parsed.workMode).toBeNull();
    expect(parsed.benefits).toEqual([]);
  });

  it("blocks unauthenticated requests on POST /api/recruiter/parse-jd-file with 401", async () => {
    const formData = new FormData();
    formData.append(
      "file",
      new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], "jd.pdf", {
        type: "application/pdf",
      }),
    );

    const req = new Request("http://localhost:3000/api/recruiter/parse-jd-file", {
      method: "POST",
      body: formData,
    });
    const res = await parseJdFilePost(req);
    expect(res.status).toBe(401);
  });
});
