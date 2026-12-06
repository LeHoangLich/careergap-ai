import { deflateRawSync, deflateSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockGenerateText, mockExtractText } = vi.hoisted(() => ({
  mockGenerateText: vi.fn(),
  mockExtractText: vi.fn(),
}));

vi.mock("ai", () => ({
  generateText: mockGenerateText,
}));

vi.mock("unpdf", async () => {
  const actual = await vi.importActual<typeof import("unpdf")>("unpdf");
  return {
    ...actual,
    extractText: mockExtractText,
  };
});

import { POST as parseFilePost } from "@/app/api/cv/parse-file/route";
import { POST as parsePdfPost } from "@/app/api/cv/parse-pdf/route";
import {
  MAX_CV_FILE_BYTES,
  MAX_CV_TEXT_CHARS,
  normalizeExtractedCvText,
} from "@/lib/cv-file-extractor";

// Minimal CRC-32 for building valid in-memory ZIP/.docx archives
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i += 1) {
    let c = i;
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[i] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function buildZipArchive(entries: Array<{ name: string; content: string }>): Uint8Array {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, "utf8");
    const rawBuf = Buffer.from(entry.content, "utf8");
    const compressed = deflateRawSync(rawBuf);
    const checksum = crc32(rawBuf);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4); // version needed
    localHeader.writeUInt16LE(0, 6); // flags
    localHeader.writeUInt16LE(8, 8); // deflate
    localHeader.writeUInt16LE(0, 10);
    localHeader.writeUInt16LE(0, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(rawBuf.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const localRecord = Buffer.concat([localHeader, nameBuf, compressed]);
    localParts.push(localRecord);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0, 8);
    centralHeader.writeUInt16LE(8, 10);
    centralHeader.writeUInt16LE(0, 12);
    centralHeader.writeUInt16LE(0, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(rawBuf.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralParts.push(Buffer.concat([centralHeader, nameBuf]));
    offset += localRecord.length;
  }

  const centralDir = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDir.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return new Uint8Array(Buffer.concat([...localParts, centralDir, eocd]));
}

function buildMinimalDocx(paragraphs: string[]): Uint8Array {
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
</Types>`;

  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`;

  const bodyXml = paragraphs
    .map((p) => `<w:p><w:r><w:t>${p}</w:t></w:r></w:p>`)
    .join("");
  const documentXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>${bodyXml}</w:body>
</w:document>`;

  return buildZipArchive([
    { name: "[Content_Types].xml", content: contentTypes },
    { name: "_rels/.rels", content: rels },
    { name: "word/document.xml", content: documentXml },
  ]);
}

function buildValidPdfStub(): Uint8Array {
  const compressed = deflateSync(Buffer.from("BT\nET", "latin1"));
  return new Uint8Array(
    Buffer.concat([
      Buffer.from("%PDF-1.4\n1 0 obj\n<< /Length ", "latin1"),
      Buffer.from(String(compressed.length), "latin1"),
      Buffer.from(" >>\nstream\n", "latin1"),
      compressed,
      Buffer.from("\nendstream\nendobj\n%%EOF", "latin1"),
    ]),
  );
}

const PNG_MAGIC_BYTES = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]);

const JPEG_MAGIC_BYTES = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]);

describe("Unified CV file extractor & POST /api/cv/parse-file", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.resetAllMocks();
    delete process.env.GEMINI_API_KEY;
    delete process.env.OPENAI_API_KEY;
    delete process.env.RATE_LIMIT_PDF_ANON_DAILY;
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it("extracts Vietnamese UTF-8 text from valid .docx via mammoth", async () => {
    const docxBytes = buildMinimalDocx([
      "Nguyễn Minh Khoa - Lập trình viên Fullstack",
      "Kinh nghiệm làm việc: 3 năm với React, TypeScript và PostgreSQL",
    ]);
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array(docxBytes)], "cv-khoa.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );

    const res = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.1" },
        body: form,
      }),
    );

    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      text: string;
      format: string;
      method: string;
      isLikelyScanned: boolean;
      wasTruncated: boolean;
    };
    expect(data.format).toBe("docx");
    expect(data.method).toBe("mammoth");
    expect(data.isLikelyScanned).toBe(false);
    expect(data.wasTruncated).toBe(false);
    expect(data.text).toContain("Nguyễn Minh Khoa");
    expect(data.text).toContain("Kinh nghiệm làm việc");
  });

  it("rejects spoofed .docx (400 INVALID_FILE_SIGNATURE) and legacy .doc (400 LEGACY_DOC_UNSUPPORTED)", async () => {
    const fakeDocxForm = new FormData();
    fakeDocxForm.append(
      "file",
      new File(["not a zip file"], "fake.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    const fakeRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.2" },
        body: fakeDocxForm,
      }),
    );
    expect(fakeRes.status).toBe(400);
    const fakeData = (await fakeRes.json()) as { code?: string };
    expect(fakeData.code).toBe("INVALID_FILE_SIGNATURE");

    const legacyDocForm = new FormData();
    legacyDocForm.append(
      "file",
      new File(
        [new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])],
        "old-cv.doc",
        { type: "application/msword" },
      ),
    );
    const legacyRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.3" },
        body: legacyDocForm,
      }),
    );
    expect(legacyRes.status).toBe(400);
    const legacyData = (await legacyRes.json()) as { code?: string };
    expect(legacyData.code).toBe("LEGACY_DOC_UNSUPPORTED");
  });

  it("extracts image CVs via Gemini Vision, falls back to OpenAI Vision, and handles offline mode gracefully", async () => {
    // 1) Gemini Vision
    process.env.GEMINI_API_KEY = "test-gemini-key";
    mockGenerateText.mockResolvedValueOnce({
      text: "Trần Thị Lan - Product Designer with 4 years of Figma and Design Systems experience.",
    });

    const pngForm = new FormData();
    pngForm.append(
      "file",
      new File([PNG_MAGIC_BYTES], "cv-lan.png", { type: "image/png" }),
    );
    const geminiRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.4" },
        body: pngForm,
      }),
    );
    expect(geminiRes.status).toBe(200);
    const geminiData = (await geminiRes.json()) as {
      format: string;
      method: string;
      text: string;
    };
    expect(geminiData.format).toBe("image");
    expect(geminiData.method).toBe("vision-gemini");
    expect(geminiData.text).toContain("Trần Thị Lan");

    // 2) OpenAI Vision fallback when only OPENAI_API_KEY is set
    delete process.env.GEMINI_API_KEY;
    process.env.OPENAI_API_KEY = "test-openai-key";
    mockGenerateText.mockResolvedValueOnce({
      text: "Le Van Hung - Backend Engineer skilled in Go, Kubernetes, and PostgreSQL.",
    });

    const jpgForm = new FormData();
    jpgForm.append(
      "file",
      new File([JPEG_MAGIC_BYTES], "cv-hung.jpg", { type: "image/jpeg" }),
    );
    const openaiRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.5" },
        body: jpgForm,
      }),
    );
    expect(openaiRes.status).toBe(200);
    const openaiData = (await openaiRes.json()) as {
      method: string;
      text: string;
    };
    expect(openaiData.method).toBe("vision-openai");
    expect(openaiData.text).toContain("Le Van Hung");

    // 3) Offline mode (no Vision keys)
    delete process.env.OPENAI_API_KEY;
    const offlineForm = new FormData();
    offlineForm.append(
      "file",
      new File([PNG_MAGIC_BYTES], "cv-offline.png", { type: "image/png" }),
    );
    const offlineRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.6" },
        body: offlineForm,
      }),
    );
    expect(offlineRes.status).toBe(200);
    const offlineData = (await offlineRes.json()) as {
      text: string;
      isLikelyScanned: boolean;
      ocrUnavailable?: boolean;
    };
    expect(offlineData.text).toBe("");
    expect(offlineData.isLikelyScanned).toBe(true);
    expect(offlineData.ocrUnavailable).toBe(true);
  });

  it("uses Gemini Vision automatically for scanned PDFs when GEMINI_API_KEY is set, and returns ocrUnavailable when offline", async () => {
    mockExtractText.mockResolvedValue({ text: [""], totalPages: 1 });
    const pdfBytes = buildValidPdfStub();

    // Online with GEMINI_API_KEY
    process.env.GEMINI_API_KEY = "test-gemini-key";
    mockGenerateText.mockResolvedValueOnce({
      text: "Phạm Quốc Bảo - Senior Data Engineer experienced in Spark, Airflow, and BigQuery.",
    });

    const onlineForm = new FormData();
    onlineForm.append(
      "file",
      new File([new Uint8Array(pdfBytes)], "scanned.pdf", {
        type: "application/pdf",
      }),
    );
    const onlineRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.7" },
        body: onlineForm,
      }),
    );
    expect(onlineRes.status).toBe(200);
    const onlineData = (await onlineRes.json()) as {
      method: string;
      isLikelyScanned: boolean;
      text: string;
    };
    expect(onlineData.method).toBe("vision-gemini");
    expect(onlineData.isLikelyScanned).toBe(false);
    expect(onlineData.text).toContain("Phạm Quốc Bảo");

    // Offline without GEMINI_API_KEY
    delete process.env.GEMINI_API_KEY;
    const offlineForm = new FormData();
    offlineForm.append(
      "file",
      new File([new Uint8Array(pdfBytes)], "scanned-offline.pdf", {
        type: "application/pdf",
      }),
    );
    const offlineRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.8" },
        body: offlineForm,
      }),
    );
    expect(offlineRes.status).toBe(200);
    const offlineData = (await offlineRes.json()) as {
      isLikelyScanned: boolean;
      ocrUnavailable?: boolean;
    };
    expect(offlineData.isLikelyScanned).toBe(true);
    expect(offlineData.ocrUnavailable).toBe(true);
  });

  it("returns 422 with code PDF_PASSWORD_PROTECTED for password-protected PDFs on both routes", async () => {
    const pwdError = new Error("No password given");
    pwdError.name = "PasswordException";
    mockExtractText.mockRejectedValue(pwdError);

    const pdfBytes = buildValidPdfStub();

    const fileForm = new FormData();
    fileForm.append(
      "file",
      new File([new Uint8Array(pdfBytes)], "locked.pdf", {
        type: "application/pdf",
      }),
    );
    const fileRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.9" },
        body: fileForm,
      }),
    );
    expect(fileRes.status).toBe(422);
    const fileData = (await fileRes.json()) as { code?: string };
    expect(fileData.code).toBe("PDF_PASSWORD_PROTECTED");

    const pdfForm = new FormData();
    pdfForm.append(
      "file",
      new File([new Uint8Array(pdfBytes)], "locked.pdf", {
        type: "application/pdf",
      }),
    );
    const pdfRes = await parsePdfPost(
      new Request("http://localhost:3000/api/cv/parse-pdf", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.10" },
        body: pdfForm,
      }),
    );
    expect(pdfRes.status).toBe(422);
    const pdfData = (await pdfRes.json()) as { code?: string };
    expect(pdfData.code).toBe("PDF_PASSWORD_PROTECTED");
  });

  it("normalizes glued 2-column CV section headings and truncates safely at 20,000 characters", () => {
    const glued =
      "Senior Frontend Developer Work Experience Built React apps Education BSc Computer Science Technical Skills TypeScript, Next.js Kinh nghiệm làm việc 3 năm Học vấn Đại học Bách Khoa Kỹ năng Node.js Dự án CareerGap AI";
    const normalized = normalizeExtractedCvText(glued);
    expect(normalized.wasTruncated).toBe(false);
    expect(normalized.text).toContain("Developer\n\nWork Experience");
    expect(normalized.text).toContain("apps\n\nEducation");
    expect(normalized.text).toContain("Science\n\nTechnical Skills");
    expect(normalized.text).toContain("Next.js\n\nKinh nghiệm làm việc");
    expect(normalized.text).toContain("năm\n\nHọc vấn");
    expect(normalized.text).toContain("Khoa\n\nKỹ năng");
    expect(normalized.text).toContain("Node.js\n\nDự án");

    const oversized = "A".repeat(MAX_CV_TEXT_CHARS + 500);
    const truncated = normalizeExtractedCvText(oversized);
    expect(truncated.wasTruncated).toBe(true);
    expect(truncated.text.length).toBe(MAX_CV_TEXT_CHARS);
  });

  it("accepts PDFs with leading newline/BOM before %PDF- (e.g. TopCV exports) and rejects spoofed PDFs", async () => {
    mockExtractText.mockResolvedValueOnce({
      text: ["Trần Trường Thịnh - Fullstack Developer skilled in .NET, React, and PostgreSQL."],
      totalPages: 2,
    });
    const pdfWithLeadingNewline = new Uint8Array(
      Buffer.concat([Buffer.from("\n", "latin1"), buildValidPdfStub()]),
    );
    const validForm = new FormData();
    validForm.append(
      "file",
      new File([pdfWithLeadingNewline], "topcv.pdf", {
        type: "application/pdf",
      }),
    );
    const validRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.12" },
        body: validForm,
      }),
    );
    expect(validRes.status).toBe(200);
    const validData = (await validRes.json()) as {
      format: string;
      method: string;
      text: string;
    };
    expect(validData.format).toBe("pdf");
    expect(validData.method).toBe("unpdf");
    expect(validData.text).toContain("Trần Trường Thịnh");

    const spoofedForm = new FormData();
    spoofedForm.append(
      "file",
      new File(["<html>not a pdf</html>"], "spoofed.pdf", {
        type: "application/pdf",
      }),
    );
    const spoofedRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.13" },
        body: spoofedForm,
      }),
    );
    expect(spoofedRes.status).toBe(400);
    const spoofedData = (await spoofedRes.json()) as { code?: string };
    expect(spoofedData.code).toBe("INVALID_FILE_SIGNATURE");
  });

  it("enforces 5 MB file size limit (413) and daily rate limit (429 with Retry-After)", async () => {
    const oversizedBytes = new Uint8Array(MAX_CV_FILE_BYTES + 1);
    const bigForm = new FormData();
    bigForm.append(
      "file",
      new File([oversizedBytes], "huge.pdf", { type: "application/pdf" }),
    );
    const bigRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": "10.0.0.11" },
        body: bigForm,
      }),
    );
    expect(bigRes.status).toBe(413);

    process.env.RATE_LIMIT_PDF_ANON_DAILY = "1";
    const uniqueIp = `198.51.100.${Math.floor(Math.random() * 200) + 10}`;
    const docxBytes = buildMinimalDocx(["Nguyen Van A - Software Engineer"]);

    const firstForm = new FormData();
    firstForm.append(
      "file",
      new File([new Uint8Array(docxBytes)], "cv1.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    const firstRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": uniqueIp },
        body: firstForm,
      }),
    );
    expect(firstRes.status).toBe(200);

    const secondForm = new FormData();
    secondForm.append(
      "file",
      new File([new Uint8Array(docxBytes)], "cv2.docx", {
        type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      }),
    );
    const secondRes = await parseFilePost(
      new Request("http://localhost:3000/api/cv/parse-file", {
        method: "POST",
        headers: { "x-forwarded-for": uniqueIp },
        body: secondForm,
      }),
    );
    expect(secondRes.status).toBe(429);
    expect(secondRes.headers.get("Retry-After")).toBeTruthy();
  });
});
