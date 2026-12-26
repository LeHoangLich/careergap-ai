import { NextResponse } from "next/server";
import { buildJdTemplateDocxBuffer } from "@/lib/jd-template-docx";

export const dynamic = "force-dynamic";

export async function GET() {
  const buffer = await buildJdTemplateDocxBuffer();

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": 'attachment; filename="CareerGap_JD_Template.docx"',
      "Cache-Control": "no-store, max-age=0",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
