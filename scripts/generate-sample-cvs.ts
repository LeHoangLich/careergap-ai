import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { SAMPLE_IT_CVS, type SampleCvItem } from "../src/lib/sample-cvs";

const SECTION_HEADINGS_RE =
  /^(?:MỤC TIÊU NGHỀ NGHIỆP|GIỚI THIỆU NGẮN|GIỚI THIỆU|TÓM TẮT|HỌC VẤN|KINH NGHIỆM LÀM VIỆC|DỰ ÁN CÁ NHÂN & ĐỒ ÁN|DỰ ÁN TIÊU BIỂU|KỸ NĂNG)$/;

const SIDEBAR_SECTIONS = new Set([
  "HỌC VẤN",
  "KỸ NĂNG",
  "MỤC TIÊU NGHỀ NGHIỆP",
  "GIỚI THIỆU NGẮN",
]);

interface ParsedSections {
  name: string;
  contact: string;
  sections: Array<{ heading: string; lines: string[] }>;
}

function parseCvSections(cvText: string): ParsedSections {
  const rawLines = cvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const name = rawLines[0] ?? "";
  const contact = rawLines[1] ?? "";
  const sections: Array<{ heading: string; lines: string[] }> = [];
  let current: { heading: string; lines: string[] } | null = null;

  for (let i = 2; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (SECTION_HEADINGS_RE.test(line)) {
      current = { heading: line, lines: [] };
      sections.push(current);
    } else if (current) {
      current.lines.push(line);
    }
  }

  return { name, contact, sections };
}

const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const NO_BORDERS = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
  insideHorizontal: NO_BORDER,
  insideVertical: NO_BORDER,
};

function renderSectionParagraphs(
  section: { heading: string; lines: string[] },
  accentHex: string,
  options: { headingUnderline?: boolean; textColor?: string } = {},
): Paragraph[] {
  const textColor = options.textColor ?? "1E293B";
  const result: Paragraph[] = [
    new Paragraph({
      spacing: { before: 160, after: 70 },
      border: options.headingUnderline
        ? {
            bottom: {
              style: BorderStyle.SINGLE,
              size: 6,
              color: accentHex,
            },
          }
        : undefined,
      children: [
        new TextRun({
          text: section.heading,
          bold: true,
          size: 21,
          color: accentHex,
        }),
      ],
    }),
  ];

  for (const line of section.lines) {
    const isBullet = line.startsWith("-");
    const isRoleLine = !isBullet && line.includes("|");
    result.push(
      new Paragraph({
        spacing: { after: 55 },
        indent: isBullet ? { left: 220 } : undefined,
        children: [
          new TextRun({
            text: line,
            bold: isRoleLine,
            size: 19,
            color: textColor,
          }),
        ],
      }),
    );
  }

  return result;
}

/**
 * 5 distinct TopCV-inspired .docx layouts:
 * 1. default_junior (TopCV Tiêu chuẩn ít kinh nghiệm): soft sage-gray sidebar + clean main column
 * 2. onepage_impressive_2 (TopCV Ấn tượng 2): sage-green top banner + 2-column split
 * 3. default_v2 (TopCV Tiêu chuẩn chuyên nghiệp): deep navy left sidebar + chronological right column
 * 4. harvard (TopCV Harvard ATS): sharp monochrome 1-column with horizontal rules
 * 5. impressive_6 (TopCV Ấn tượng 6): steel-blue accent header + right sidebar layout
 */
async function buildTopCvStyleDocx(
  item: SampleCvItem,
  layoutIdx: number,
): Promise<Buffer> {
  const parsed = parseCvSections(item.cvTextVi);

  // Layout 4: TopCV Harvard (Monochrome 1-column ATS)
  if (layoutIdx === 3) {
    const children: Paragraph[] = [
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: parsed.name,
            bold: true,
            size: 32,
            color: "000000",
          }),
        ],
      }),
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { after: 140 },
        border: {
          bottom: { style: BorderStyle.SINGLE, size: 12, color: "000000" },
        },
        children: [
          new TextRun({
            text: parsed.contact,
            size: 19,
            color: "334155",
          }),
        ],
      }),
    ];

    for (const sec of parsed.sections) {
      children.push(
        ...renderSectionParagraphs(sec, "000000", {
          headingUnderline: true,
          textColor: "0F172A",
        }),
      );
    }

    return Packer.toBuffer(new Document({ sections: [{ children }] }));
  }

  const leftSections = parsed.sections.filter((s) =>
    SIDEBAR_SECTIONS.has(s.heading),
  );
  const mainSections = parsed.sections.filter(
    (s) => !SIDEBAR_SECTIONS.has(s.heading),
  );

  // Layout 1: TopCV Tiêu chuẩn ít kinh nghiệm (#DBE9EC soft accent header + 2-col)
  if (layoutIdx === 0) {
    const accent = "1F3F57";
    const children = [
      new Paragraph({
        shading: { type: ShadingType.CLEAR, color: "auto", fill: "DBE9EC" },
        spacing: { before: 80, after: 40 },
        children: [
          new TextRun({
            text: `  ${parsed.name}`,
            bold: true,
            size: 30,
            color: accent,
          }),
        ],
      }),
      new Paragraph({
        shading: { type: ShadingType.CLEAR, color: "auto", fill: "DBE9EC" },
        spacing: { after: 180 },
        children: [
          new TextRun({
            text: `  ${parsed.contact}`,
            size: 19,
            color: "334155",
          }),
        ],
      }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 35, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: "auto", fill: "F6F8F9" },
                margins: { top: 120, bottom: 120, left: 140, right: 140 },
                children: leftSections.flatMap((s) =>
                  renderSectionParagraphs(s, accent, { headingUnderline: true }),
                ),
              }),
              new TableCell({
                width: { size: 65, type: WidthType.PERCENTAGE },
                margins: { top: 120, bottom: 120, left: 200, right: 100 },
                children: mainSections.flatMap((s) =>
                  renderSectionParagraphs(s, accent, { headingUnderline: true }),
                ),
              }),
            ],
          }),
        ],
      }),
    ];

    return Packer.toBuffer(new Document({ sections: [{ children }] }));
  }

  // Layout 2: TopCV Ấn tượng 2 (#5C8373 green banner + 2-column)
  if (layoutIdx === 1) {
    const accent = "5C8373";
    const children = [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 100, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: "auto", fill: accent },
                margins: { top: 180, bottom: 180, left: 220, right: 220 },
                children: [
                  new Paragraph({
                    spacing: { after: 60 },
                    children: [
                      new TextRun({
                        text: parsed.name,
                        bold: true,
                        size: 32,
                        color: "FFFFFF",
                      }),
                    ],
                  }),
                  new Paragraph({
                    children: [
                      new TextRun({
                        text: parsed.contact,
                        size: 19,
                        color: "E2F1EA",
                      }),
                    ],
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
      new Paragraph({ spacing: { after: 100 }, children: [] }),
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 36, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: "auto", fill: "F2F6F4" },
                margins: { top: 120, bottom: 120, left: 140, right: 140 },
                children: leftSections.flatMap((s) =>
                  renderSectionParagraphs(s, accent, { headingUnderline: true }),
                ),
              }),
              new TableCell({
                width: { size: 64, type: WidthType.PERCENTAGE },
                margins: { top: 120, bottom: 120, left: 200, right: 100 },
                children: mainSections.flatMap((s) =>
                  renderSectionParagraphs(s, accent, { headingUnderline: true }),
                ),
              }),
            ],
          }),
        ],
      }),
    ];

    return Packer.toBuffer(new Document({ sections: [{ children }] }));
  }

  // Layout 3: TopCV Tiêu chuẩn chuyên nghiệp (#1F3F57 deep navy left sidebar)
  if (layoutIdx === 2) {
    const navy = "1F3F57";
    const children = [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        borders: NO_BORDERS,
        rows: [
          new TableRow({
            children: [
              new TableCell({
                width: { size: 35, type: WidthType.PERCENTAGE },
                shading: { type: ShadingType.CLEAR, color: "auto", fill: navy },
                margins: { top: 200, bottom: 200, left: 160, right: 160 },
                children: [
                  new Paragraph({
                    spacing: { after: 60 },
                    children: [
                      new TextRun({
                        text: parsed.name,
                        bold: true,
                        size: 28,
                        color: "FFFFFF",
                      }),
                    ],
                  }),
                  new Paragraph({
                    spacing: { after: 160 },
                    children: [
                      new TextRun({
                        text: parsed.contact,
                        size: 18,
                        color: "CBD5E1",
                      }),
                    ],
                  }),
                  ...leftSections.flatMap((s) =>
                    renderSectionParagraphs(s, "93C5FD", {
                      headingUnderline: false,
                      textColor: "F1F5F9",
                    }),
                  ),
                ],
              }),
              new TableCell({
                width: { size: 65, type: WidthType.PERCENTAGE },
                margins: { top: 180, bottom: 180, left: 220, right: 120 },
                children: mainSections.flatMap((s) =>
                  renderSectionParagraphs(s, navy, { headingUnderline: true }),
                ),
              }),
            ],
          }),
        ],
      }),
    ];

    return Packer.toBuffer(new Document({ sections: [{ children }] }));
  }

  // Layout 5: TopCV Ấn tượng 6 (#4E7B8B steel-blue header + right sidebar)
  const steel = "4E7B8B";
  const children = [
    new Paragraph({
      spacing: { after: 50 },
      border: {
        left: { style: BorderStyle.SINGLE, size: 24, color: steel },
      },
      indent: { left: 160 },
      children: [
        new TextRun({
          text: parsed.name,
          bold: true,
          size: 32,
          color: steel,
        }),
      ],
    }),
    new Paragraph({
      spacing: { after: 180 },
      indent: { left: 160 },
      children: [
        new TextRun({
          text: parsed.contact,
          size: 19,
          color: "475569",
        }),
      ],
    }),
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      borders: NO_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: 64, type: WidthType.PERCENTAGE },
              margins: { top: 100, bottom: 100, left: 80, right: 180 },
              children: mainSections.flatMap((s) =>
                renderSectionParagraphs(s, steel, { headingUnderline: true }),
              ),
            }),
            new TableCell({
              width: { size: 36, type: WidthType.PERCENTAGE },
              shading: { type: ShadingType.CLEAR, color: "auto", fill: "F1F5F9" },
              margins: { top: 120, bottom: 120, left: 140, right: 140 },
              children: leftSections.flatMap((s) =>
                renderSectionParagraphs(s, steel, { headingUnderline: true }),
              ),
            }),
          ],
        }),
      ],
    }),
  ];

  return Packer.toBuffer(new Document({ sections: [{ children }] }));
}

async function main() {
  const outDir = path.resolve(process.cwd(), "demo-output", "sample-cvs-topcv");
  mkdirSync(outDir, { recursive: true });

  const layoutNames = [
    "TopCV Tiêu chuẩn (Ít kinh nghiệm)",
    "TopCV Ấn tượng 2 (Header xanh rêu + 2 cột)",
    "TopCV Tiêu chuẩn Chuyên nghiệp (Sidebar Navy)",
    "TopCV Harvard (ATS 1 cột chuẩn Senior)",
    "TopCV Ấn tượng 6 (Sidebar phải xanh thép)",
  ];

  for (let i = 0; i < SAMPLE_IT_CVS.length; i += 1) {
    const item = SAMPLE_IT_CVS[i];
    const buffer = await buildTopCvStyleDocx(item, i);
    const outPath = path.join(outDir, item.fileName);
    writeFileSync(outPath, buffer);
    console.log(
      `Generated [${layoutNames[i]}] -> ${item.fileName} (${buffer.length} bytes)`,
    );
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
