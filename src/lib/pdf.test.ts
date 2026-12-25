import assert from "node:assert/strict";
import { test } from "node:test";
import { inflateSync } from "node:zlib";
import { pdfResponse, resumePdf } from "./pdf.ts";

const pages = (pdf: Uint8Array) => {
  const file = Buffer.from(pdf);
  const found: string[] = [];
  for (let at = file.indexOf("stream\n"); at >= 0; at = file.indexOf("stream\n", file.indexOf("endstream", at) + 10)) {
    const page = inflateSync(file.subarray(at + 7, file.indexOf("\nendstream", at))).toString();
    found.push([...page.matchAll(/<([0-9a-f]*)>/g)].map((m) => Buffer.from(m[1], "hex").toString("latin1")).join(""));
  }
  return found;
};

test("a resume becomes one page of real text", () => {
  const [page, ...more] = pages(resumePdf("# Asha Rao\na@b.in | Pune\n\n## Skills\n- **Languages:** C++, Python\n\n## Projects\n### Shop | 2025 - 2026\n- Built “search” – 40% faster · São Paulo 🚀", "Asha Resume"));
  assert.equal(more.length, 0);
  // “ ” – have their own places in the PDF text encoding.
  assert.equal(page, "Asha Raoa@b.in | PuneSkills•Languages: C++, PythonProjectsShop2025 - 2026•Built \x93search\x94 \x96 40% faster · São Paulo ".replace(/•/g, "\x95"));
});

test("a long resume runs on to more pages and loses nothing", () => {
  const lines = Array.from({ length: 150 }, (_, i) => `- Point ${i} of many`);
  const all = pages(resumePdf(`# Name\n${lines.join("\n")}`, "x"));
  assert.ok(all.length > 1);
  for (let i = 0; i < 150; i++) assert.ok(all.join("").includes(`Point ${i} of`), String(i));
});

test("the download is private and its name is safe", () => {
  const { headers } = pdfResponse("# A", 'Asha "x"\r\nSet-Cookie: a=b Resume Acme/../');
  assert.equal(headers.get("cache-control"), "private, no-store");
  assert.doesNotMatch(headers.get("content-disposition")!, /[\r\n/]|"x"/);
});
