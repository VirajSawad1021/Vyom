import { tell } from "./ask.ts";
import { cross, findings, groupsOf, measureOf, measures, readTable, split, type Table, type View } from "./data.ts";
import { SHOPS, shopTable, type ShopId } from "./shops.ts";
import { listed, type Found } from "./tools.ts";

/** The questions any connected AI can put to any business's table. */
export type DataArgs = { shop?: ShopId; file?: string; csv?: string; measure?: string; by?: string; and?: string; only?: Record<string, string> };
export type DataTool = "describe_data" | "find_insights" | "split_data";
const FROM = { shop: `A sample business: ${listed(SHOPS.map((s) => s.id))}. Left out, it is cafe`, csv: "Any business's own table as CSV text, used instead of a sample. Nothing is stored" };
/** The saved files of the shop whose key the AI holds. */
export type Own = { names: string[]; table: (name?: string) => Table };
export const OWN_FILE = "One of the business's own saved files, by name. Left out, it is the newest";
export const DATA_TOOLS: { name: DataTool; title: string; about: string; args: Record<string, string>; example: DataArgs }[] = [
  { name: "describe_data", title: "Describe the data", about: "Reads any table and says what it can be split by and what can be measured.", args: FROM, example: { shop: "grocery" } },
  { name: "find_insights", title: "Find what stands out", about: "Compares every group, alone and in pairs, and returns what is clearly different from the rest.", args: FROM, example: { shop: "grocery" } },
  { name: "split_data", title: "Split the data", about: "Measures one thing by one or two dimensions, for all rows or only some of them.", args: { ...FROM, measure: "What to measure, by the name describe_data gives", by: "The column to split by", and: "A second column to split by", only: "Keep only rows with these values, for example {\"Sold through\": \"Table\"}" }, example: { shop: "cafe", measure: "Cancelled or sent back", by: "Sold through", and: "Time of day" } },
];

const round = (n: number) => Math.round(n * 1000) / 1000;
export function runData(name: DataTool, a: DataArgs, own?: Own): Found {
  const t = a.csv ? readTable(a.csv, "Your table") : own && !a.shop ? own.table(a.file) : shopTable(a.shop ?? "cafe"), dims = groupsOf(t), all = measures(t);
  if (name === "describe_data") return {
    said: `${t.name}: ${t.rows.length.toLocaleString("en-IN")} ${t.what}. They can be split by ${listed(dims.map((d) => d.name.toLowerCase()))}.`,
    data: { rows: t.rows.length, split_by: dims.map((d) => { const v = [...new Set(t.rows.map((r) => r[d.name]))]; return { name: d.name, different_values: v.length, ...(d.kind === "date" ? {} : { values: v.slice(0, 12) }) }; }), measure: all.map((m) => m.name), not_used: t.left, made_up_sample: !!t.sample, ...(own ? { saved_files: own.names } : {}) },
  };
  if (name === "find_insights") {
    const f = findings(t);
    return { said: f.length ? f.slice(0, 2).map((x) => x.said).join(" ") : "Nothing stands out clearly.", data: { shop: t.name, note: "These go together in the data. They are not proof of a cause.", findings: f.map((x) => ({ finding: x.said, rows: x.here.n, split_by: [x.view.by, x.view.and].filter(Boolean), only: x.view.only })) } };
  }
  const col = (n: string) => { const c = dims.find((d) => d.name.toLowerCase() === n.toLowerCase()); if (!c) throw new Error(`There is no "${n}" to split by. Try ${dims.map((d) => d.name).join(", ")}.`); return c.name; };
  if (a.and && a.by && a.and.toLowerCase() === a.by.toLowerCase()) throw new Error("Pick two different columns.");
  const only = a.only && Object.fromEntries(Object.entries(a.only).map(([c, v]) => { const n = col(c), hit = t.rows.find((r) => String(r[n]).toLowerCase() === v.toLowerCase()); if (!hit) throw new Error(`No row has "${v}" for ${n}.`); return [n, String(hit[n])]; }));
  const view: View = { measure: a.measure ? measureOf(t, a.measure).key : all[0].key, by: col(a.by ?? dims.find((d) => d.kind === "group" && !d.made)?.name ?? dims[0].name), ...(a.and ? { and: col(a.and) } : {}), ...(only ? { only } : {}) };
  const rows = view.and ? cross(t, { ...view, and: view.and }, 12).cells.flat().filter((c) => c.n) : split(t, view).slice(0, 60);
  return { said: tell(t, view), data: { shop: t.name, measure: measureOf(t, view.measure).name, by: view.and ? [view.by, view.and] : view.by, only, groups: rows.map((p) => ({ name: p.name, value: round(p.value), rows: p.n })) } };
}
