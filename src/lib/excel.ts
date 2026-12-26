import { toCsv } from "./csv.ts";

/**
 * Reads the sales sheet of an Excel file, as CSV. An .xlsx is a zip of small XML files, and only the values are needed:
 * no formulas run, and nothing leaves the browser.
 */
const MOST = 80_000_000, text = new TextDecoder();
const NOT = "This Excel file could not be read. In Excel, choose Save as and pick CSV, then try again.";

/** Opens the files whose names pass, out of a zip. */
async function unzip(file: Uint8Array, want: (name: string) => boolean) {
  const v = new DataView(file.buffer, file.byteOffset, file.byteLength), out = new Map<string, string>();
  let end = file.length - 22, size = 0;
  while (end >= 0 && v.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error(NOT);
  for (let i = 0, at = v.getUint32(end + 16, true); i < v.getUint16(end + 10, true); i++) {
    if (v.getUint32(at, true) !== 0x02014b50) throw new Error(NOT);
    const how = v.getUint16(at + 10, true), packed = v.getUint32(at + 20, true), n = v.getUint16(at + 28, true), from = v.getUint32(at + 42, true), name = text.decode(file.subarray(at + 46, at + 46 + n));
    at += 46 + n + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
    if (!want(name)) continue;
    const start = from + 30 + v.getUint16(from + 26, true) + v.getUint16(from + 28, true), part = file.slice(start, start + packed);
    if (how !== 0 && how !== 8) throw new Error(NOT);
    const s = new Blob([part]).stream(), r = (how ? s.pipeThrough(new DecompressionStream("deflate-raw")) : s).getReader(), bits: Uint8Array[] = [];
    // A tiny file can unpack to something huge, so it is counted as it opens.
    for (let x = await r.read(); !x.done; x = await r.read()) { size += x.value.length; if (size > MOST) throw new Error("This Excel file is too big. Export a shorter period and try again."); bits.push(x.value); }
    out.set(name, await new Blob(bits as BlobPart[]).text());
  }
  return out;
}

const plain = (s: string) => s.replace(/&(?:#x([\da-f]+)|#(\d+)|(lt|gt|quot|apos|amp));/gi, (_, h, d, n) => (n ? { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" }[n as string]! : String.fromCodePoint(Math.min(0x10ffff, parseInt(h ?? d, h ? 16 : 10)))));
/** The words in a cell. How to say a word aloud, which Japanese files carry, is left out. */
const words = (xml: string) => [...xml.replace(/<rPh\b[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => plain(m[1])).join("");
const said = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];
/** Whether a number format shows a date, once words, colours and escaped letters are out of it. */
const dated = (f: string) => { const s = f.replace(/"[^"]*"|\[[^\]]*\]|\\.|_.|\*./g, ""); return /[yd]/i.test(s) || /h.*m|m.*s/i.test(s); };
const two = (n: number) => String(n).padStart(2, "0");
/** Excel counts days from the end of 1899, or from 1904 in old Mac files. */
function moment(n: number, from1904: boolean) {
  const s = Math.round((n + (from1904 ? 1462 : 0)) * 86400), d = new Date(Date.UTC(1899, 11, 30) + s * 1000), clock = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}`;
  return n < 1 ? clock : `${d.toISOString().slice(0, 10)}${s % 86400 ? ` ${clock}` : ""}`;
}
const column = (ref: string) => [...ref.replace(/\d+$/, "")].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

export async function readExcel(file: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(file);
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error("This is an older or password-protected Excel file. In Excel, choose Save as and pick .xlsx or CSV, without a password.");
  let parts: Map<string, string>;
  try { parts = await unzip(bytes, (n) => /^xl\/(workbook|sharedStrings|styles)\.xml$|^xl\/_rels\/workbook\.xml\.rels$|^xl\/worksheets\/[^/]+\.xml$/.test(n)); }
  catch (e) { throw e instanceof RangeError || e instanceof TypeError ? new Error(NOT) : e; }
  const book = parts.get("xl/workbook.xml"), from1904 = /<workbookPr[^>]*\sdate1904="(1|true)"/.test(book ?? "");
  if (!book) throw new Error(NOT);
  const shared = [...(parts.get("xl/sharedStrings.xml") ?? "").matchAll(/<si(?:\s[^>]*)?>([\s\S]*?)<\/si>|<si\s*\/>/g)].map((m) => words(m[1] ?? ""));
  const styles = parts.get("xl/styles.xml") ?? "", formats = new Map([...styles.matchAll(/<numFmt\s[^>]*>/g)].map(([t]) => [Number(said(t, "numFmtId")), dated(plain(said(t, "formatCode") ?? ""))]));
  const days = [...(styles.match(/<cellXfs[\s\S]*?<\/cellXfs>/)?.[0] ?? "").matchAll(/<xf\s[^>]*>/g)].map(([t]) => { const id = Number(said(t, "numFmtId") ?? 0); return formats.get(id) ?? ((id >= 14 && id <= 22) || (id >= 45 && id <= 47)); });
  const files = new Map([...(parts.get("xl/_rels/workbook.xml.rels") ?? "").matchAll(/<Relationship\s[^>]*>/g)].map(([t]) => [said(t, "Id"), said(t, "Target")?.replace(/^\/?(xl\/)?/, "xl/")]));
  // Hidden sheets are often lists behind a form, so only what the owner can see is read. The fullest one is the sales.
  const sheets = [...book.matchAll(/<sheet\s[^>]*>/g)].filter(([t]) => !/\sstate="(hidden|veryHidden)"/.test(t)).map(([t]) => parts.get(files.get(said(t, "r:id")) ?? "") ?? "");
  const cells = (xml: string) => xml.match(/<c\s/g)?.length ?? 0, sheet = sheets.sort((a, b) => cells(b) - cells(a))[0];
  if (!sheet || !cells(sheet)) throw new Error("This Excel file has no rows to read.");
  const rows = [...sheet.matchAll(/<row(?:\s[^>]*)?>([\s\S]*?)<\/row>/g)].map(([, row]) => {
    const out: (string | number)[] = [];
    for (const [, tag, body = ""] of row.matchAll(/<c((?:\s[^>]*?)?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const at = said(tag, "r") ? column(said(tag, "r")!) : out.length, kind = said(tag, "t") ?? "n", raw = body.match(/<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/)?.[1];
      if (at > 200) continue;
      while (out.length < at) out.push("");
      out[at] = kind === "inlineStr" ? words(body) : raw === undefined || kind === "e" ? "" : kind === "s" ? (shared[Number(raw)] ?? "") : kind === "b" ? (raw === "1" ? "Yes" : "No") : kind === "n" ? (days[Number(said(tag, "s") ?? 0)] ? moment(Number(raw), from1904) : Number(Number(raw).toPrecision(15))) : plain(raw);
    }
    return out;
  });
  return toCsv(rows);
}
