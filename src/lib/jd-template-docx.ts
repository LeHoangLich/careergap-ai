import {
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

export const JD_TEMPLATE_MARKER = "[CAREERGAP_JD_TEMPLATE_V1]";

export interface JdTemplateFieldDef {
  key:
    | "title"
    | "city"
    | "workMode"
    | "level"
    | "salaryMin"
    | "salaryMax"
    | "mustHaveSkills"
    | "niceToHaveSkills"
    | "summary"
    | "description"
    | "requirements"
    | "benefits";
  label: string;
  hint: string;
  placeholder: string;
  multiline?: boolean;
}

export const JD_TEMPLATE_FIELDS: readonly JdTemplateFieldDef[] = [
  {
    key: "title",
    label: "1. Tiêu đề vị trí / Job Title",
    hint: "Tên vị trí tuyển dụng rõ ràng (tối thiểu 3 ký tự).",
    placeholder: "<<VD: Fresher Full-Stack Web Developer (Node.js & React)>>",
  },
  {
    key: "city",
    label: "2. Tỉnh / Thành phố / City",
    hint: "Nhập 1 trong 63 tỉnh/thành phố Việt Nam (VD: Ho Chi Minh, Ha Noi, Da Nang, Can Tho...). Nếu làm từ xa, chọn Remote ở mục Hình thức làm việc.",
    placeholder: "<<VD: Ho Chi Minh>>",
  },
  {
    key: "workMode",
    label: "3. Hình thức làm việc / Work Mode",
    hint: "Chọn 1 trong 3 giá trị: At Office | Hybrid | Remote",
    placeholder: "<<VD: Hybrid>>",
  },
  {
    key: "level",
    label: "4. Cấp bậc / Level",
    hint: "Chọn 1 trong 6 giá trị: Intern | Fresher | Junior | Mid-Senior | Senior | Lead",
    placeholder: "<<VD: Fresher>>",
  },
  {
    key: "salaryMin",
    label: "5. Lương tối thiểu (USD) / Salary Min (USD)",
    hint: "Chỉ nhập số nguyên USD (để trống nếu chưa công bố).",
    placeholder: "<<VD: 600>>",
  },
  {
    key: "salaryMax",
    label: "6. Lương tối đa (USD) / Salary Max (USD)",
    hint: "Chỉ nhập số nguyên USD >= Lương tối thiểu (để trống nếu chưa công bố).",
    placeholder: "<<VD: 900>>",
  },
  {
    key: "mustHaveSkills",
    label: "7. Kỹ năng bắt buộc / Must-have Skills",
    hint: "Các kỹ năng cốt lõi, phân cách bằng dấu phẩy.",
    placeholder: "<<VD: TypeScript, React, Node.js, PostgreSQL, Git>>",
  },
  {
    key: "niceToHaveSkills",
    label: "8. Kỹ năng ưu tiên / Nice-to-have Skills",
    hint: "Các kỹ năng điểm cộng, phân cách bằng dấu phẩy (có thể để trống).",
    placeholder: "<<VD: Docker, Next.js, AWS>>",
  },
  {
    key: "summary",
    label: "9. Tóm tắt ngắn / Short Summary",
    hint: "1–2 câu giới thiệu ngắn gọn về vai trò và đội ngũ.",
    placeholder: "<<Nhập tóm tắt vị trí công việc tại đây>>",
    multiline: true,
  },
  {
    key: "description",
    label: "10. Mô tả chi tiết / Detailed Description",
    hint: "Trách nhiệm chính, sản phẩm đang phát triển và quy trình làm việc.",
    placeholder: "<<Nhập mô tả chi tiết công việc tại đây (mỗi ý 1 dòng)>>",
    multiline: true,
  },
  {
    key: "requirements",
    label: "11. Yêu cầu công việc / Requirements",
    hint: "Mỗi dòng 1 ý yêu cầu về kinh nghiệm, kiến thức, ngoại ngữ.",
    placeholder: "<<Mỗi dòng 1 yêu cầu (VD: Nắm vững TypeScript và REST API)>>",
    multiline: true,
  },
  {
    key: "benefits",
    label: "12. Quyền lợi & Phúc lợi / Benefits",
    hint: "Mỗi dòng 1 ý quyền lợi (lương tháng 13, bảo hiểm, đào tạo...).",
    placeholder: "<<Mỗi dòng 1 phúc lợi (VD: Lương tháng 13, bảo hiểm sức khỏe)>>",
    multiline: true,
  },
] as const;

export interface BuildJdTemplateOptions {
  values?: Partial<Record<JdTemplateFieldDef["key"], string>>;
}

const BORDER_COLOR = "CBD5E1";

/**
 * Generates a standardized CareerGap AI Job Description .docx file.
 * Recruiters can fill in the right column (or leave fields blank) and upload
 * the file back to /recruiter for 100% deterministic, zero-hallucination auto-fill.
 */
export async function buildJdTemplateDocxBuffer(
  options: BuildJdTemplateOptions = {},
): Promise<Buffer> {
  const values = options.values ?? {};

  const rows: TableRow[] = [
    new TableRow({
      tableHeader: true,
      children: [
        new TableCell({
          width: { size: 38, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, color: "auto", fill: "1E3A8A" },
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: "Trường thông tin / Field",
                  bold: true,
                  color: "FFFFFF",
                  size: 21,
                }),
              ],
            }),
          ],
        }),
        new TableCell({
          width: { size: 62, type: WidthType.PERCENTAGE },
          shading: { type: ShadingType.CLEAR, color: "auto", fill: "1E3A8A" },
          children: [
            new Paragraph({
              children: [
                new TextRun({
                  text: "Nội dung tuyển dụng (Nhập tại đây) / Recruiter Input",
                  bold: true,
                  color: "FFFFFF",
                  size: 21,
                }),
              ],
            }),
          ],
        }),
      ],
    }),
  ];

  for (const field of JD_TEMPLATE_FIELDS) {
    const provided = values[field.key];
    const displayValue =
      provided !== undefined ? provided : field.placeholder;
    const isPlaceholder = provided === undefined;

    const valueLines = displayValue.split(/\r?\n/);

    rows.push(
      new TableRow({
        children: [
          new TableCell({
            width: { size: 38, type: WidthType.PERCENTAGE },
            shading: { type: ShadingType.CLEAR, color: "auto", fill: "F8FAFC" },
            children: [
              new Paragraph({
                spacing: { after: 60 },
                children: [
                  new TextRun({
                    text: `[${field.key}] ${field.label}`,
                    bold: true,
                    color: "0F172A",
                    size: 20,
                  }),
                ],
              }),
              new Paragraph({
                children: [
                  new TextRun({
                    text: field.hint,
                    italics: true,
                    color: "64748B",
                    size: 17,
                  }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 62, type: WidthType.PERCENTAGE },
            children: valueLines.map(
              (line) =>
                new Paragraph({
                  spacing: { after: 60 },
                  children: [
                    new TextRun({
                      text: line,
                      italics: isPlaceholder,
                      color: isPlaceholder ? "94A3B8" : "0F172A",
                      size: 20,
                    }),
                  ],
                }),
            ),
          }),
        ],
      }),
    );
  }

  const doc = new Document({
    sections: [
      {
        properties: {},
        children: [
          new Paragraph({
            heading: HeadingLevel.HEADING_1,
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: "MẪU MÔ TẢ CÔNG VIỆC CHUẨN — CAREERGAP AI",
                bold: true,
                color: "1E3A8A",
                size: 28,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 100 },
            children: [
              new TextRun({
                text: JD_TEMPLATE_MARKER,
                bold: true,
                color: "475569",
                size: 16,
              }),
            ],
          }),
          new Paragraph({
            spacing: { after: 200 },
            children: [
              new TextRun({
                text: "Hướng dẫn nhanh: Thay thế các dòng gợi ý <<...>> ở cột bên phải bằng thông tin tuyển dụng thực tế (giữ nguyên mã [key] ở cột bên trái). Trường nào chưa có thông tin hãy xóa trống hoặc giữ nguyên <<...>> — hệ thống sẽ KHÔNG tự bịa dữ liệu mà để trống để bạn tự bổ sung trên giao diện.",
                color: "334155",
                size: 19,
              }),
            ],
          }),
          new Table({
            width: { size: 100, type: WidthType.PERCENTAGE },
            borders: {
              top: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
              bottom: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
              left: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
              right: { style: BorderStyle.SINGLE, size: 1, color: BORDER_COLOR },
              insideHorizontal: {
                style: BorderStyle.SINGLE,
                size: 1,
                color: BORDER_COLOR,
              },
              insideVertical: {
                style: BorderStyle.SINGLE,
                size: 1,
                color: BORDER_COLOR,
              },
            },
            rows,
          }),
        ],
      },
    ],
  });

  return Packer.toBuffer(doc);
}
