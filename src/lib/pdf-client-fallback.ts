const PDF_SYNTAX_NOISE =
  /^(?:obj|endobj|stream|endstream|xref|trailer|startxref|FlateDecode|Filter|Length|Type|Font|Page|Pages|Catalog|Resources|ProcSet|MediaBox|Parent|Kids|Count|Subtype|BaseFont|Encoding|WinAnsiEncoding|Identity-H)$/i;

function decodePdfEscapes(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    const ch = raw[i];
    if (ch !== "\\") {
      out += ch;
      continue;
    }

    const next = raw[i + 1];
    if (next === undefined) break;

    if (next === "n") {
      out += "\n";
      i += 1;
    } else if (next === "r") {
      out += " ";
      i += 1;
    } else if (next === "t") {
      out += " ";
      i += 1;
    } else if (next === "(" || next === ")" || next === "\\") {
      out += next;
      i += 1;
    } else if (/[0-7]/.test(next)) {
      const octal = raw.slice(i + 1, i + 4).match(/^[0-7]{1,3}/)?.[0] ?? next;
      const code = parseInt(octal, 8);
      if (code >= 32 && code <= 126) {
        out += String.fromCharCode(code);
      }
      i += octal.length;
    } else {
      out += next;
      i += 1;
    }
  }
  return out;
}

function extractPdfOperatorsText(content: string): string[] {
  const fragments: string[] = [];
  const btBlocks = content.match(/\bBT\b[\s\S]*?\bET\b/g) ?? [];

  for (const block of btBlocks) {
    const literalRegex = /\((?:\\.|[^\\()])*\)/g;
    let match: RegExpExecArray | null = literalRegex.exec(block);
    while (match) {
      const inner = match[0].slice(1, -1);
      const decoded = decodePdfEscapes(inner)
        .replace(/[^\x20-\x7E\u00A0-\u1EF9\n]/g, " ")
        .replace(/\s+/g, " ")
        .trim();
      if (decoded.length >= 2 && !PDF_SYNTAX_NOISE.test(decoded)) {
        fragments.push(decoded);
      }
      match = literalRegex.exec(block);
    }
  }

  return fragments;
}

async function tryInflateStream(
  chunk: Uint8Array,
  format: "deflate" | "deflate-raw",
): Promise<string | null> {
  if (typeof DecompressionStream === "undefined") {
    return null;
  }

  try {
    const ds = new DecompressionStream(format);
    const writer = ds.writable.getWriter();
    const writePromise = writer.write(new Uint8Array(chunk)).then(() => writer.close());
    const responseTextPromise = new Response(ds.readable).text();
    const [, text] = await Promise.all([writePromise, responseTextPromise]);
    return text;
  } catch {
    return null;
  }
}

export async function extractReadablePdfText(bytes: Uint8Array): Promise<string> {
  const latin1 = new TextDecoder("latin1").decode(bytes);
  const collected: string[] = [];

  collected.push(...extractPdfOperatorsText(latin1));

  const streamRegex = /stream\r?\n([\s\S]*?)\r?\nendstream/g;
  let streamMatch: RegExpExecArray | null = streamRegex.exec(latin1);
  let streamCount = 0;

  while (streamMatch && streamCount < 24) {
    streamCount += 1;
    const rawStream = streamMatch[1];
    if (rawStream && rawStream.length > 0 && rawStream.length < 512_000) {
      const streamBytes = new Uint8Array(rawStream.length);
      for (let i = 0; i < rawStream.length; i += 1) {
        streamBytes[i] = rawStream.charCodeAt(i) & 0xff;
      }

      const inflated =
        (await tryInflateStream(streamBytes, "deflate")) ??
        (await tryInflateStream(streamBytes, "deflate-raw"));

      if (inflated) {
        collected.push(...extractPdfOperatorsText(inflated));
      }
    }
    streamMatch = streamRegex.exec(latin1);
  }

  if (collected.length > 0) {
    return collected.join(" ").replace(/\s+/g, " ").trim();
  }

  return "";
}
