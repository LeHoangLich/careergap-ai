import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { Document, HeadingLevel, Packer, Paragraph, TextRun } from "docx";
import { SAMPLE_IT_CVS } from "../src/lib/sample-cvs";

const SECTION_HEADINGS_RE =
  /^(?:MỤC TIÊU NGHỀ NGHIỆP|GIỚI THIỆU NGẮN|GIỚI THIỆU|TÓM TẮT|HỌC VẤN|KINH NGHIỆM LÀM VIỆC|DỰ ÁN CÁ NHÂN & ĐỒ ÁN|DỰ ÁN TIÊU BIỂU|KỸ NĂNG)$/;

async function buildCvDocx(cvText: string): Promise<Buffer> {
  const lines = cvText.split(/\r?\n/);
  const paragraphs: Paragraph[] = [];

  lines.forEach((rawLine, index) => {
    const line = rawLine.trim();
    if (!line) {
      return;
    }

    if (index === 0) {
      paragraphs.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_1,
          spacing: { after: 80 },
          children: [
            new TextRun({
              text: line,
              bold: true,
              size: 30,
              color: "0F172A",
            }),
          ],
        }),
      );
      return;
    }

    if (index === 1) {
      paragraphs.push(
        new Paragraph({
          spacing: { after: 180 },
          children: [
            new TextRun({
              text: line,
              size: 20,
              color: "475569",
            }),
          ],
        }),
      );
      return;
    }

    if (SECTION_HEADINGS_RE.test(line)) {
      paragraphs.push(
        new Paragraph({
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 200, after: 80 },
          children: [
            new TextRun({
              text: line,
              bold: true,
              size: 23,
              color: "1E3A8A",
            }),
          ],
        }),
      );
      return;
    }

    paragraphs.push(
      new Paragraph({
        spacing: { after: 70 },
        children: [
          new TextRun({
            text: line,
            size: 21,
            color: "1E293B",
          }),
        ],
      }),
    );
  });

  const doc = new Document({
    sections: [{ children: paragraphs }],
  });

  return Packer.toBuffer(doc);
}

async function main() {
  const outDir = path.resolve(process.cwd(), "demo-output", "sample-cvs");
  mkdirSync(outDir, { recursive: true });

  for (const item of SAMPLE_IT_CVS) {
    const buffer = await buildCvDocx(item.cvTextVi);
    const outPath = path.join(outDir, item.fileName);
    writeFileSync(outPath, buffer);
    console.log(`Generated ${outPath} (${buffer.length} bytes)`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
