import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { POST as parsePdfPost } from "@/app/api/cv/parse-pdf/route";
import { extractReadablePdfText } from "@/components/CareerGapStudio";

function buildFlatePdfWithMetadata(): Uint8Array {
  const streamContent =
    "BT\n/F1 12 Tf\n72 720 Td\n(Nguyen Minh Khoa - Fullstack Developer skilled in .NET, React, and PostgreSQL) Tj\nET";
  const compressed = deflateSync(Buffer.from(streamContent, "latin1"));

  const objects: string[] = [
    "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
    "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
    "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n",
    "4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n",
    `5 0 obj\n<< /Filter /FlateDecode /Length ${compressed.length} >>\nstream\n`,
    // binary compressed stream goes here
    "\nendstream\nendobj\n",
    "6 0 obj\n<< /Creator (react-pdf) /Producer (react-pdf) /Title <FEFF004300560020004C00EA> >>\nendobj\n",
  ];

  const header = Buffer.from("%PDF-1.4\n", "latin1");
  const beforeStream = Buffer.from(objects.slice(0, 5).join(""), "latin1");
  const afterStream = Buffer.from(objects.slice(5).join(""), "latin1");

  const body = Buffer.concat([header, beforeStream, compressed, afterStream]);

  // Build valid xref table for objects 1..6
  const offsets: number[] = [];
  for (let id = 1; id <= 6; id += 1) {
    const marker = Buffer.from(`${id} 0 obj\n`, "latin1");
    offsets.push(body.indexOf(marker));
  }

  const xrefLines = ["xref\n0 7\n0000000000 65535 f \n"];
  for (const off of offsets) {
    xrefLines.push(`${String(off).padStart(10, "0")} 00000 n \n`);
  }
  const xrefBuf = Buffer.from(
    `${xrefLines.join("")}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${body.length}\n%%EOF\n`,
    "latin1",
  );

  return new Uint8Array(Buffer.concat([body, xrefBuf]));
}

describe("POST /api/cv/parse-pdf & PDF cleanup", () => {
  it("rejects missing file or non-PDF payload with 400", async () => {
    const emptyForm = new FormData();
    const missingRes = await parsePdfPost(
      new Request("http://localhost:3000/api/cv/parse-pdf", {
        method: "POST",
        body: emptyForm,
      }),
    );
    expect(missingRes.status).toBe(400);

    const badForm = new FormData();
    badForm.append(
      "file",
      new File(["plain text not a pdf"], "fake.pdf", {
        type: "application/pdf",
      }),
    );
    const badRes = await parsePdfPost(
      new Request("http://localhost:3000/api/cv/parse-pdf", {
        method: "POST",
        body: badForm,
      }),
    );
    expect(badRes.status).toBe(400);
  });

  it("extracts compressed FlateDecode text cleanly via unpdf without leaking metadata or UTF-16BE BOM", async () => {
    const pdfBytes = buildFlatePdfWithMetadata();
    const form = new FormData();
    form.append(
      "file",
      new File([new Uint8Array(pdfBytes)], "cv.pdf", {
        type: "application/pdf",
      }),
    );

    const res = await parsePdfPost(
      new Request("http://localhost:3000/api/cv/parse-pdf", {
        method: "POST",
        body: form,
      }),
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      text: string;
      pages: number;
      isLikelyScanned?: boolean;
    };
    expect(data.pages).toBe(1);
    expect(data.isLikelyScanned).toBe(false);
    expect(data.text).toContain("Nguyen Minh Khoa");
    expect(data.text).toContain(".NET, React, and PostgreSQL");
    expect(data.text).not.toContain("react-pdf");
    expect(data.text).not.toContain("þÿ");
  });

  it("flags image/empty PDFs with isLikelyScanned: true", async () => {
    const emptyCompressed = deflateSync(Buffer.from("BT\nET", "latin1"));
    const objects = [
      "1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n",
      "2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n",
      "3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R >>\nendobj\n",
      `4 0 obj\n<< /Filter /FlateDecode /Length ${emptyCompressed.length} >>\nstream\n`,
      "\nendstream\nendobj\n",
    ];
    const header = Buffer.from("%PDF-1.4\n", "latin1");
    const body = Buffer.concat([
      header,
      Buffer.from(objects.slice(0, 4).join(""), "latin1"),
      emptyCompressed,
      Buffer.from(objects[4], "latin1"),
    ]);
    const offsets = [1, 2, 3, 4].map((id) =>
      body.indexOf(Buffer.from(`${id} 0 obj\n`, "latin1")),
    );
    const xrefLines = ["xref\n0 5\n0000000000 65535 f \n"];
    for (const off of offsets) {
      xrefLines.push(`${String(off).padStart(10, "0")} 00000 n \n`);
    }
    const xrefBuf = Buffer.from(
      `${xrefLines.join("")}trailer\n<< /Size 5 /Root 1 0 R >>\nstartxref\n${body.length}\n%%EOF\n`,
      "latin1",
    );
    const pdfBytes = new Uint8Array(Buffer.concat([body, xrefBuf]));

    const form = new FormData();
    form.append(
      "file",
      new File([pdfBytes], "scanned.pdf", { type: "application/pdf" }),
    );
    const res = await parsePdfPost(
      new Request("http://localhost:3000/api/cv/parse-pdf", {
        method: "POST",
        body: form,
      }),
    );
    expect(res.status).toBe(200);
    const data = (await res.json()) as {
      text: string;
      isLikelyScanned?: boolean;
    };
    expect(data.text).toBe("");
    expect(data.isLikelyScanned).toBe(true);
  });

  it("extractReadablePdfText does not leak raw metadata when no uncompressed BT..ET blocks exist", async () => {
    const rawMetadataOnlyPdf = new TextEncoder().encode(
      "%PDF-1.4\n1 0 obj << /Creator (react-pdf) /Author (þÿCV) >> endobj\n%%EOF",
    );
    const extracted = await extractReadablePdfText(rawMetadataOnlyPdf);
    expect(extracted).toBe("");
  });
});
