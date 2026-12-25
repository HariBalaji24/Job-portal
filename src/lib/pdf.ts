import { deflateSync } from "node:zlib";

// Draws the resume as a PDF with the two Helvetica fonts that every PDF reader
// has built in. The text stays text, so hiring software can read it.

const A4 = { width: 595.28, height: 841.89 };
const MARGIN = { x: 38, y: 32 };
/** The largest size that fits one page is used. */
const SIZES = [10, 9.75, 9.5, 9.25, 9, 8.75, 8.5];

// How wide each letter is, in thousandths of the font size, for the codes 32 to 255.
const widths = (list: string) => list.split(" ").map(Number);
const REGULAR = widths(
  "278 278 355 556 556 889 667 191 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 278 278 584 584 584 556 1015 667 667 722 722 667 611 778 722 278 500 667 556 833 722 778 667 778 722 667 611 722 667 944 667 667 611 278 278 278 469 556 333 556 556 500 556 556 278 556 556 222 222 500 222 833 556 556 556 556 333 500 278 556 500 722 500 500 500 334 260 334 584 350 556 350 222 556 333 1000 556 556 333 1000 667 333 1000 350 611 350 350 222 222 333 333 350 556 1000 333 1000 500 333 944 350 500 667 278 333 556 556 556 556 260 556 333 737 370 556 584 333 737 333 400 584 333 333 333 556 537 278 333 333 365 556 834 834 834 611 667 667 667 667 667 667 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 500 556 556 556 556 278 278 278 278 556 556 556 556 556 556 556 584 611 556 556 556 556 500 556 500",
);
const BOLD = widths(
  "278 333 474 556 556 889 722 238 333 333 389 584 278 333 278 278 556 556 556 556 556 556 556 556 556 556 333 333 584 584 584 611 975 722 722 722 722 667 611 778 722 278 556 722 611 833 722 778 667 778 722 667 611 722 667 944 667 667 611 333 278 333 584 556 333 556 611 556 611 556 333 611 611 278 278 556 278 889 611 611 611 611 389 556 333 611 556 778 556 556 500 389 280 389 584 350 556 350 278 556 500 1000 556 556 333 1000 667 333 1000 350 611 350 350 278 278 500 500 350 556 1000 333 1000 556 333 944 350 500 667 278 333 556 556 556 556 280 556 333 737 370 556 584 333 737 333 400 584 333 333 333 611 556 278 333 333 365 556 834 834 834 611 722 722 722 722 722 722 1000 722 667 667 667 667 278 278 278 278 722 722 778 778 778 778 778 584 778 722 722 722 722 667 667 611 556 556 556 556 556 556 889 556 556 556 556 556 278 278 278 278 611 611 611 611 611 611 611 584 611 611 611 611 611 556 611 556",
);

// Letters that the PDF text encoding keeps at other places than Unicode does.
const MOVED: Record<string, number> = {
  "€": 128, "‚": 130, "„": 132, "…": 133, "‘": 145, "’": 146, "“": 147, "”": 148, "•": 149, "–": 150, "—": 151, "™": 153,
  "→": 45, "‑": 45, "−": 45, "\u202f": 32, "\u2009": 32,
};

/** Turns text into the codes the fonts know. Accents they lack are dropped, and so are emoji. */
function encode(text: string): number[] {
  return [...text.replaceAll("₹", "Rs. ")].flatMap((char) => {
    const known = (c: string) => MOVED[c] ?? (c >= " " && c <= "~" ? c.charCodeAt(0) : c >= "\u00a0" && c <= "\u00ff" ? c.charCodeAt(0) : null);
    const code = known(char) ?? known(char.normalize("NFD")[0]);
    return code === null ? [] : [code];
  });
}

type Word = { codes: number[]; bold: boolean };
const widthOf = ({ codes, bold }: Word, size: number) =>
  codes.reduce((sum, code) => sum + (bold ? BOLD : REGULAR)[code - 32], 0) * (size / 1000);

/** Splits "plain **bold** plain" into words. */
const wordsOf = (text: string, bold = false): Word[] =>
  text.split(/\*\*(.+?)\*\*/).flatMap((part, i) =>
    part.split(/(?<= )/).filter(Boolean).map((word) => ({ codes: encode(word), bold: bold || i % 2 === 1 })),
  );

function draw(markdown: string, size: number): string[] {
  const pages: string[] = [];
  let out = "";
  let y = A4.height - MARGIN.y;
  const right = A4.width - MARGIN.x;
  const need = (height: number) => {
    if (y - height >= MARGIN.y) return;
    pages.push(out);
    out = "";
    y = A4.height - MARGIN.y;
  };
  const put = (words: Word[], x: number, at: number) => {
    for (const word of words) {
      const hex = Buffer.from(word.codes).toString("hex");
      out += `BT /${word.bold ? "B" : "R"} ${at} Tf ${x.toFixed(2)} ${y.toFixed(2)} Td <${hex}> Tj ET\n`;
      x += widthOf(word, at);
    }
  };
  /** Writes words from x to the right edge, on as many lines as it takes. */
  const write = (words: Word[], x: number, at: number, edge = right) => {
    let line: Word[] = [];
    let used = 0;
    const flush = () => {
      need(at * 1.28);
      y -= at * 1.28;
      put(line, x, at);
      line = [];
      used = 0;
    };
    for (const word of words) {
      const width = widthOf(word, at);
      // A space at the end of a line may hang over the edge.
      if (line.length && x + used + width - (word.codes.at(-1) === 32 ? 0.278 * at : 0) > edge) flush();
      line.push(word);
      used += width;
    }
    if (line.length) flush();
  };

  for (const raw of markdown.replace(/\r/g, "").split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    if (line.startsWith("### ")) {
      const [name, ...rest] = line.slice(4).split(" | ");
      const side = wordsOf(rest.join(", "));
      const sideWidth = side.reduce((sum, word) => sum + widthOf(word, size), 0);
      // Keeps a heading together with the first lines under it.
      need(size * 6);
      y -= size * 0.35;
      write(wordsOf(name, true), MARGIN.x, size * 1.02, right - sideWidth - 12);
      put(side, right - sideWidth, size);
    } else if (line.startsWith("## ")) {
      need(size * 7);
      y -= size * 0.6;
      write(wordsOf(line.slice(3), true), MARGIN.x, size * 1.15);
      y -= size * 0.3;
      out += `0.6 w ${MARGIN.x} ${y.toFixed(2)} m ${right} ${y.toFixed(2)} l S\n`;
      y -= size * 0.1;
    } else if (line.startsWith("# ")) write(wordsOf(line.slice(2), true), MARGIN.x, size * 1.9);
    else {
      const bullet = line.match(/^[-*•]\s+(.*)/);
      if (!bullet) write(wordsOf(line), MARGIN.x, size);
      else {
        // Measured first, so the dot lands on the page that the text starts on.
        need(size * 1.28);
        y -= size * 1.28;
        put(wordsOf("•"), MARGIN.x + 3, size);
        y += size * 1.28;
        write(wordsOf(bullet[1]), MARGIN.x + size * 1.1, size);
      }
    }
  }
  return [...pages, out];
}

/** A PDF of the resume, on one page when it fits. */
export function resumePdf(markdown: string, title: string): Uint8Array<ArrayBuffer> {
  const tries = SIZES.map((size) => draw(markdown, size));
  const pages = tries.find((p) => p.length === 1) ?? tries[2];
  const objects: Buffer[] = [];
  const add = (body: string | Buffer) => objects.push(Buffer.from(body));
  const hexText = (text: string) => `<feff${Buffer.from(text, "utf16le").swap16().toString("hex")}>`;
  const pageId = (i: number) => 6 + i * 2;
  add("<< /Type /Catalog /Pages 2 0 R /Lang (en-IN) >>");
  add(`<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${pageId(i)} 0 R`).join(" ")}] >>`);
  for (const font of ["Helvetica", "Helvetica-Bold"]) add(`<< /Type /Font /Subtype /Type1 /BaseFont /${font} /Encoding /WinAnsiEncoding >>`);
  add(`<< /Title ${hexText(title)} >>`);
  pages.forEach((page, i) => {
    add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${A4.width} ${A4.height}] /Resources << /Font << /R 3 0 R /B 4 0 R >> >> /Contents ${pageId(i) + 1} 0 R >>`);
    const data = deflateSync(page);
    add(Buffer.concat([Buffer.from(`<< /Length ${data.length} /Filter /FlateDecode >>\nstream\n`), data, Buffer.from("\nendstream")]));
  });

  const parts: Buffer[] = [Buffer.from("%PDF-1.4\n")];
  const offsets: number[] = [];
  let length = parts[0].length;
  objects.forEach((body, i) => {
    offsets.push(length);
    const object = Buffer.concat([Buffer.from(`${i + 1} 0 obj\n`), body, Buffer.from("\nendobj\n")]);
    parts.push(object);
    length += object.length;
  });
  parts.push(Buffer.from(
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${length}\n%%EOF\n`,
  ));
  return new Uint8Array(Buffer.concat(parts));
}

/** The answer a browser saves as a file. Nothing on the way may keep a copy. */
export const pdfResponse = (resume: string, name: string) =>
  new Response(resumePdf(resume, name), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${name.replace(/[^\w .-]+/g, "").trim() || "Resume"}.pdf"`,
      "Cache-Control": "private, no-store",
    },
  });
