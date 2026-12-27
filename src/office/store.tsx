"use client";

import { learn } from "@/lib/ahead";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Answer } from "@/lib/agent";
import { findings, groupsOf, measures, readTable, type Table, type View } from "@/lib/data";
import type { Span } from "@/lib/board";
import { parse, put, type Pinned, type Talk } from "@/lib/chats";
import { decide, owed, type Decision, type Payout, type Scenario, type Store } from "@/lib/engine";
import { readExcel } from "@/lib/excel";
import { count, rs } from "@/lib/format";
import { reply } from "@/lib/reply";
import { sampleStore } from "@/lib/sample";
import { SHOPS, shopTable, type ShopId } from "@/lib/shops";
import { blankStore } from "@/lib/tools";
import type { FileInfo, Home } from "@/lib/home";
import { RECORDS } from "@/lib/records";
import { nepali } from "@/lib/nepali";
import { readStatement, type Statement } from "@/lib/statement";
import { hush, speak, tongue } from "./voice";

const SORRY = "माफ गर्नुहोस्, मैले यो प्रश्न बुझिनँ। अर्को तरिकाले सोध्नुहोस्, जस्तै: हिजो कति बिक्री भयो?", BUTTON = "यो काम म नेपालीमा भनेर गर्न सक्दिनँ। पानामा भएको बटन थिच्नुहोस्।";
const PLAIN: Scenario = { payoutOn: null, cancelled: {} };
export type Paper = { name: string; csv: string; read: Statement };
type Say = { id: number; text: string; undo?: () => void; bad?: boolean };
/** What is open: a made-up shop, or one of the owner's own files. An id of null is a file that is not saved. */
export type Space = { sample: ShopId } | { sample?: undefined; file: string | null };
/** One question, the steps taken so far, and what came back. */
export type Asked = { id: number; q: string; got: Answer; done: number; /** The table it was asked about. */ table: Table | null };
type Shop = {
  /** Older conversations kept in this browser, and the one that is open. */ talks: Talk[]; talk: string; openTalk: (c: Talk) => Promise<void>; dropTalk: (c: Talk) => void; nameTalk: (c: Talk, title: string) => void;
  pins: Pinned[]; /** Pins a chart, or takes the pin off. */ pin: (p: Pinned) => void;
  /** Who is signed in, with their files and key. Null means nobody. */
  /** The day it is, where the shop is. */ today: string; /** Sales that need a yes from whoever is signed in. */ waiting: number; setWaiting: (n: number) => void;
  home: Home | null; enter: (path: "account" | "session", a: Record<string, string>) => Promise<string | void>; /** Keeps what is open for after a visit to Google. */ park: () => void; nameShop: (name: string) => Promise<void>; signOut: () => Promise<void>; leave: (password: string) => Promise<void>; setKey: (ending: string | null) => void;
  space: Space; data: Table | null; busy: boolean; openSample: (id: ShopId) => void; openFile: (id: string) => Promise<Table | null>; openOwn: () => void;
  /** Approved sales changed: what the charts can read is now this, or nothing. */ booked: (f: FileInfo | null) => void;
  addFile: (f?: File) => Promise<void>; /** A payment statement that was just opened, waiting for the owner to say it was read right. */ paper: Paper | null; settle: (how: "payments" | "whole" | "drop") => Promise<void>; rename: (f: FileInfo, name: string) => Promise<void>; remove: (f: FileInfo) => Promise<void>;
  /** What the dashboard shows, and which days of it. */
  view: View | null; setView: (v: View) => void; span: Span | null; setSpan: (s: Span | null) => void;
  /** Puts an answer or a finding on the dashboard and brings it into sight. `landed` is true once after that. */
  look: (v: View) => void; landed: () => boolean;
  log: Asked[]; ask: (q: string, aloud?: boolean) => Promise<string | void>; /** Talking with Vyom, over the whole screen. */ calling: boolean; setCalling: (on: boolean) => void; clear: () => void; /** The chat, where it opens over the page. */ chat: boolean; setChat: (on: boolean) => void; /** Where the chat sits: along the bottom, or beside the page. */ side: boolean; setSide: (on: boolean) => void; /** The sign-in window: for a new shop, for one coming back, or closed. */ signing: "" | "new" | "back"; setSigning: (as: "" | "new" | "back") => void;
  /** The cash plan of whatever is open. `plan` is null where there is none to show. */
  plan: "sample" | "own" | null; saved: "" | "saving" | "saved" | "failed"; store: Store; scenario: Scenario; now: Decision; pieces: number; guess: boolean;
  /** A quiet change, such as typing in a field. */
  edit: (f: (s: Store) => Store) => void;
  /** A change that says what it did and can be undone. */
  act: (text: string, f: (s: Store) => Store, clear?: Partial<Scenario>) => void;
  imagine: (s: Partial<Scenario>) => void; receive: (p: Payout, part?: number) => void; order: () => void; arrive: () => void; restart: () => void;
  says: Say | null; tell: (text: string, more?: Partial<Say>) => void; dismiss: () => void;
};
const Context = createContext<Shop | null>(null);
export const useShop = () => useContext(Context)!;

export async function call<T = unknown>(method: string, path: string, body?: unknown): Promise<T> {
  const r = await fetch(`/api/${path}`, { method, ...(body === undefined ? {} : { headers: { "content-type": "application/json" }, body: JSON.stringify(body) }) }).catch(() => { throw new Error("Vyom's server did not answer. Check that it is running, then try again."); });
  const got = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(got.error ?? "Something went wrong. Try again.");
  return got as T;
}
const why = (e: unknown) => (e instanceof Error ? e.message : "Something went wrong. Try again.");
const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches, wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
// Where the owner likes the chat is remembered in this browser. A narrow screen has no room for it beside the page.
const SIDE = "vyom-chat-side", heard = new Set<() => void>(), WIDE = "(min-width: 1280px)";
let beside = "";
const likes = () => { try { return localStorage.getItem(SIDE) ?? beside; } catch { return beside; } };
const hear = (f: () => void) => { const q = matchMedia(WIDE); heard.add(f); q.addEventListener("change", f); return () => { heard.delete(f); q.removeEventListener("change", f); }; };
// Conversations are kept in this browser only, and never sent anywhere.
const TALKS = "vyom-chats", none: Talk[] = [], told = new Set<() => void>();
let read: Talk[] | null = null;
const talksNow = () => { if (!read) { try { read = parse(localStorage.getItem(TALKS)); } catch { read = []; } } return read; };
const keepTalks = (l: Talk[]) => { if (l === read) return; read = l; try { localStorage.setItem(TALKS, JSON.stringify(l)); } catch {} told.forEach((f) => f()); };
const hearTalks = (f: () => void) => { const other = (e: StorageEvent) => { if (e.key === TALKS) { read = null; f(); } }; told.add(f); addEventListener("storage", other); return () => { told.delete(f); removeEventListener("storage", other); }; };
/** A table opens on its main number, split the way that shows the most. */
const first = (t: Table): View => {
  const m = measures(t)[0], f = findings(t).find((x) => x.view.and && x.view.by !== m.column)?.view, g = groupsOf(t).filter((c) => c.kind === "group");
  return { measure: m.key, by: f?.by ?? g[0].name, ...(f?.and ? { and: f.and } : {}) };
};

export function Provider({ start, today, children }: { start: Home | null; today: string; children: React.ReactNode }) {
  const router = useRouter(), path = usePathname(), named = useSearchParams().get("shop"), wanted = SHOPS.find((s) => s.id === named)?.id;
  const [home, setHome] = useState(start), [space, setSpace] = useState<Space>(() => (wanted || !start ? { sample: wanted ?? "cafe" } : { file: start.files[0]?.id ?? null }));
  const [data, setData] = useState<Table | null>(() => (space.sample ? shopTable(space.sample) : null)), [view, setView] = useState<View | null>(() => (data ? first(data) : null));
  const [calling, setCalling] = useState(false), [paper, setPaper] = useState<Paper | null>(null), [waiting, setWaiting] = useState(0);
  const [busy, setBusy] = useState(!space.sample && !!space.file), [log, setLog] = useState<Asked[]>([]), [pins, setPins] = useState<Pinned[]>([]), [talk, setTalk] = useState(""), [chat, setChat] = useState(false), [span, setSpan] = useState<Span | null>(null), [signing, setSigning] = useState<Shop["signing"]>(""), [says, setSays] = useState<Say | null>(null);
  const [sample, setSample] = useState(sampleStore), [own, setOwn] = useState<Store | null>(start?.plan ?? null), [scenario, setScenario] = useState(PLAIN), [saved, setSaved] = useState<Shop["saved"]>("");
  const draft = useRef<{ name: string; csv: string } | null>(null), turn = useRef(0), load = useRef(0), kept = useRef(own), here = useRef(path), jump = useRef(false);
  useEffect(() => { here.current = path; }, [path]);

  const mine = !space.sample, plan: Shop["plan"] = mine ? "own" : space.sample === "clothes" ? "sample" : null;
  const store = useMemo(() => (mine ? own ?? blankStore(home?.user.shop ?? "Your business", today) : sample), [mine, own, sample, home, today]);
  const now = useMemo(() => decide(store, scenario), [store, scenario]), pieces = now.lines.reduce((s, l) => s + l.add, 0);
  const setStore = (f: (s: Store) => Store) => (mine ? setOwn((o) => f(o ?? store)) : setSample(f));

  const tell = (text: string, more: Partial<Say> = {}) => setSays((o) => ({ id: (o?.id ?? 0) + 1, text, ...more })), dismiss = () => setSays(null), oops = (e: unknown) => tell(why(e), { bad: true });
  useEffect(() => { if (!says) return; const t = setTimeout(() => setSays(null), says.bad ? 14000 : 9000); return () => clearTimeout(t); }, [says]);

  // The owner's own cash plan is saved a moment after the last change, and at once when the page is left.
  const user = home?.user.email;
  useEffect(() => {
    if (!user || !own || own === kept.current) return;
    let done = false;
    const send = async (last?: boolean) => {
      if (done) return;
      done = true;
      try { const r = await fetch("/api/plan", { method: "PUT", keepalive: last, headers: { "content-type": "application/json" }, body: JSON.stringify(own) }); if (!r.ok) throw 0; kept.current = own; setSaved("saved"); } catch { setSaved("failed"); }
    };
    const t = setTimeout(() => { setSaved("saving"); void send(); }, 600), away = () => { if (document.hidden) void send(true); };
    document.addEventListener("visibilitychange", away);
    return () => { clearTimeout(t); document.removeEventListener("visibilitychange", away); };
  }, [own, user]);

  const side = useSyncExternalStore(hear, () => likes() === "yes" && matchMedia(WIDE).matches, () => false);
  const setSide = (on: boolean) => { beside = on ? "yes" : ""; try { localStorage.setItem(SIDE, beside); } catch {} heard.forEach((f) => f()); };
  const clear = () => { turn.current++; setLog([]); setPins([]); setTalk(""); };
  const look = (v: View) => { jump.current = true; const { span: days, ...rest } = v; setSpan(days ?? null); setView(rest); setChat(false); if (here.current !== "/shop/insights") router.push("/shop/insights"); };
  const pin = (p: Pinned) => { const had = pins; if (!had.some((x) => x.id === p.id)) return setPins([p, ...had]); setPins(had.filter((x) => x.id !== p.id)); tell("The chart is unpinned.", { undo: () => { setPins(had); dismiss(); } }); };
  const landed = () => { const was = jump.current; jump.current = false; return was; };
  const show = (s: Space, t: Table | null) => { load.current++; clear(); setScenario(PLAIN); setSpan(null); setSpace(s); setData(t); setView(t && first(t)); setBusy(false); };
  const openSample = (id: ShopId) => show({ sample: id }, shopTable(id));
  const openFile = async (id: string): Promise<Table | null> => {
    show({ file: id }, null);
    setBusy(true);
    const n = load.current;
    try { const f = await call<FileInfo & { csv: string }>("GET", `files/${id}`); if (n === load.current) { const t = readTable(f.csv, f.name); show({ file: id }, t); return t; } } catch (e) { if (n === load.current) { setBusy(false); oops(e); } }
    return null;
  };
  const openOwn = () => { const f = home?.files[0]; if (f) void openFile(f.id); else if (draft.current) show({ file: null }, readTable(draft.current.csv, draft.current.name)); else show({ file: null }, null); };
  const all = useSyncExternalStore(hearTalks, talksNow, () => none), files = home?.files, talks = useMemo(() => all.filter((c) => c.sample || files?.some((f) => f.id === c.file)), [all, files]);
  const openTalk = async (c: Talk) => {
    const same = data && (c.sample ? space.sample === c.sample : !space.sample && space.file === c.file);
    if (c.sample && !same) openSample(c.sample);
    const t = same ? data : c.sample ? shopTable(c.sample) : await openFile(c.file!);
    if (!t) return;
    turn.current = Math.max(turn.current, ...c.turns.map((x) => x.id)) + 1;
    setTalk(c.id); setPins(c.pins); setLog(c.turns.map((x) => ({ ...x, done: x.got.steps.length + 1, table: t })));
  };
  const dropTalk = (c: Talk) => { const had = talksNow(); keepTalks(had.filter((x) => x.id !== c.id)); if (c.id === talk) clear(); tell("The chat is deleted.", { undo: () => { keepTalks([c, ...talksNow().filter((x) => x.id !== c.id)].sort((a, b) => b.at - a.at)); dismiss(); } }); };
  const nameTalk = (c: Talk, title: string) => keepTalks(talksNow().map((x) => (x.id === c.id ? { ...x, title } : x)));
  // Each finished answer is kept. A file that isn't saved can't be opened again, so neither can its chat.
  useEffect(() => {
    const whose = space.sample ? { sample: space.sample } : space.file ? { file: space.file } : null;
    if (!whose || !talk || !data || !log.length || log.some((x) => x.done <= x.got.steps.length)) return;
    keepTalks(put(talksNow(), { id: talk, at: Date.now(), ...whose, name: data.name, turns: log.map(({ id, q, got }) => ({ id, q, got })), pins }));
  }, [log, pins, talk, space, data]);
  const boot = useRef(() => { if (!space.sample && space.file) void openFile(space.file); });
  useEffect(() => { boot.current(); }, []);

  const keep = async (d: { name: string; csv: string }) => { const f = await call<FileInfo>("POST", "files", d); setHome((h) => h && { ...h, files: [f, ...h.files] }); draft.current = null; return f; };
  const addFile = async (f?: File) => {
    if (!f) return;
    dismiss();
    try {
      if (home && home.user.role !== "owner") throw new Error("Only the owner can add files. You can add sales under Records.");
      if (f.size > 10_000_000) throw new Error("This file is over 10 MB. Export a shorter period and try again.");
      if (/\.pdf$/i.test(f.name)) throw new Error("Vyom can't read a PDF. Download it as Excel or CSV instead, and open that.");
      const d = { name: f.name.replace(/\.[^.]+$/, ""), csv: /\.xls[xm]?$/i.test(f.name) ? await readExcel(await f.arrayBuffer()) : await f.text() }, read = readStatement(d.csv, d.name);
      if (read) setPaper({ ...d, read }); else await addText(d);
    } catch (e) { oops(e); }
  };
  const addText = async (d: { name: string; csv: string }) => {
    try {
      const t = readTable(d.csv, d.name);
      if (home) { const got = await keep(d); show({ file: got.id }, { ...t, name: got.name }); tell(`${got.name} is saved in your account.`); } else { draft.current = d; show({ file: null }, t); }
      if (!["/shop", "/shop/insights", "/shop/dimensions"].includes(here.current)) router.push("/shop");
    } catch (e) { oops(e); }
  };
  const settle: Shop["settle"] = async (how) => { const p = paper; setPaper(null); if (p && how !== "drop") await addText({ name: p.name, csv: how === "payments" ? p.read.csv : p.csv }); };
  const enter: Shop["enter"] = async (where, a) => {
    const got = await call<Home | { confirm: string }>("POST", where, a), d = draft.current;
    if ("confirm" in got) return got.confirm;
    const h = got;
    dismiss();
    kept.current = h.plan && { ...h.plan, today };
    // What was filled in before signing in is kept, unless this shop already has a plan.
    if (h.user.role !== "owner") { setOwn(null); draft.current = null; } else if (kept.current) setOwn(kept.current); else if (own) setOwn({ ...own, shop: h.user.shop });
    setHome(h);
    setSigning("");
    if (d && h.user.role === "owner") { try { const f = await keep(d); show({ file: f.id }, readTable(d.csv, f.name)); tell(`${f.name} is saved in your account.`); } catch (e) { oops(e); } } else if (h.files[0]) void openFile(h.files[0].id); else show({ file: null }, null);
  };
  /** Google takes over the whole page, so what is open waits in this tab until they are back. */
  const park = () => { try { sessionStorage.setItem("vyom-parked", JSON.stringify({ draft: draft.current, own })); } catch { /* Too big to wait here. They can add the file again. */ } };
  const back = useRef(async () => {
    const how = new URLSearchParams(location.search).get("google");
    if (!how) return;
    history.replaceState(null, "", location.pathname);
    let kept: { draft?: { name: string; csv: string }; own?: Store } = {};
    try { kept = JSON.parse(sessionStorage.getItem("vyom-parked") ?? "{}"); sessionStorage.removeItem("vyom-parked"); } catch { /* Nothing was waiting. */ }
    if (how !== "in" || !home) { if (kept.draft) await addText(kept.draft); return tell(how === "off" ? "Signing in with Google isn't set up yet." : "Signing in with Google didn't work. Try again, or use your email.", { bad: true }); }
    if (home.user.role !== "owner") return;
    if (kept.own && !home.plan) setOwn({ ...kept.own, shop: home.user.shop });
    if (kept.draft) await addText(kept.draft);
  });
  useEffect(() => { void back.current(); }, []);
  const nameShop = async (shop: string) => { await call("PATCH", "account", { shop }); setHome((h) => h && { ...h, user: { ...h.user, shop: shop.trim() } }); setOwn((o) => o && { ...o, shop: shop.trim() }); };
  const out = () => { dismiss(); keepTalks(talksNow().filter((c) => c.sample)); kept.current = null; draft.current = null; setHome(null); setOwn(null); setWaiting(0); setSaved(""); openSample("cafe"); router.push("/shop"); };
  const signOut = async () => { try { if (own && own !== kept.current) await call("PUT", "plan", own); await call("DELETE", "session"); out(); } catch (e) { oops(e); } };
  const leave = async (password: string) => { await call("DELETE", "account", { password }); out(); tell("Your account and everything in it are deleted."); };
  const booked = (f: FileInfo | null) => {
    const old = home?.files.find((x) => x.id === RECORDS);
    if (!home || (old?.rows === f?.rows && old?.added === f?.added)) return;
    const files = [...(f ? [f] : []), ...home.files.filter((x) => x.id !== RECORDS)].sort((a, b) => b.added - a.added);
    setHome({ ...home, files });
    if (space.sample || (space.file && space.file !== RECORDS)) return;
    if (files[0]) void openFile(files[0].id); else show({ file: null }, null);
  };
  const patch = (id: string, name: string) => { setHome((h) => h && { ...h, files: h.files.map((x) => (x.id === id ? { ...x, name } : x)) }); if (!space.sample && space.file === id) setData((t) => t && { ...t, name }); };
  const rename = async (f: FileInfo, name: string) => { await call("PATCH", `files/${f.id}`, { name }); patch(f.id, name); tell(`Renamed to ${name}.`, { undo: () => { void call("PATCH", `files/${f.id}`, { name: f.name }).then(() => { patch(f.id, f.name); dismiss(); }, oops); } }); };
  const remove = async (f: FileInfo) => {
    try {
      await call("DELETE", `files/${f.id}`);
      const rest = home!.files.filter((x) => x.id !== f.id);
      setHome((h) => h && { ...h, files: rest });
      if (!space.sample && space.file === f.id) { if (rest[0]) void openFile(rest[0].id); else show({ file: null }, null); }
      tell(`${f.name} is deleted.`, { undo: () => { void call("PATCH", `files/${f.id}`, { restore: true }).then(() => { setHome((h) => h && { ...h, files: [...h.files, f].sort((a, b) => b.added - a.added) }); void openFile(f.id); dismiss(); }, oops); } });
    } catch (e) { oops(e); }
  };

  const act: Shop["act"] = (text, f, clear) => {
    // Undo puts back exactly what was on screen, and retires as soon as anything else changes.
    const before = { store, scenario };
    tell(text, { undo: () => { setStore(() => before.store); setScenario(before.scenario); dismiss(); } });
    setStore(f);
    if (clear) setScenario((o) => ({ ...o, ...clear }));
  };
  const imagine = (s: Partial<Scenario>) => { dismiss(); setScenario((o) => ({ ...o, ...s })); };
  const receive = (p: Payout, part = owed(p)) => act(`${rs(part)} from ${p.courier} is now in your cash.`, (s) => ({ ...s, cash: s.cash + part, payouts: s.payouts.map((x) => (x.id === p.id ? { ...x, received: x.received + part } : x)) }), { payoutOn: null });
  const order = () => act(`${count(pieces, "piece")} marked as ordered.`, (s) => ({ ...s, committed: Object.fromEntries(now.lines.filter((l) => l.total).map((l) => [l.product.sku, l.total])) }));
  /** The stock is here and paid for: it goes on the shelf and the money leaves the till. */
  const arrive = () => act("Your order is on the shelf, and its cost has left your cash.", (s) => ({ ...s, cash: Math.max(0, s.cash - now.committedSpend), products: s.products.map((p) => ({ ...p, stock: (p.stock ?? 0) + (s.committed[p.sku] ?? 0) })), committed: {} }));
  const restart = () => act("The sample is back to the start.", sampleStore, PLAIN);

  const ask = async (q: string, aloud?: boolean) => {
    const answer = () => reply(store, scenario, data, q, mine ? (own ? "own" : null) : plan), n = ++turn.current, pace = calm() ? 0 : 1, at = (done: number) => setLog((l) => l.map((x) => (x.id === n ? { ...x, done } : x)));
    let got = answer();
    const ne = tongue() === "ne" || nepali(q), foreign = nepali(q);
    if (foreign && data) got = { steps: [], say: SORRY, next: got.next, lost: true };
    dismiss(); hush();
    if (!log.length) setTalk(`${Date.now().toString(36)}${n}`);
    setLog((l) => [...l.filter((x) => x.done > x.got.steps.length), { id: n, q, got, done: 0, table: data }]);
    setChat(true);
    // A forecast may be waiting for the trained model. Answer once, with whichever won, and never keep someone waiting long.
    if (await Promise.race([learn(), wait(3000).then(() => false)]) && !foreign) { got = answer(); setLog((l) => l.map((x) => (x.id === n ? { ...x, got } : x))); }
    if (n !== turn.current) return;
    // The written rules did not follow it. A language model may put it in words they know; the figures still come from the rules.
    if (got.lost && data) {
      const known = groupsOf(data), before = log.at(-1)?.q;
      setLog((l) => l.map((x) => (x.id === n ? { ...x, got: { ...got, steps: [{ doing: "Work out what you mean", tool: null, found: "" }] } } : x)));
      const said = await call<{ q?: string | null; text?: string | null }>("POST", ne ? "nepali" : "understand", { q: q.slice(0, 200), ...(before ? { before: before.slice(0, 200) } : {}), what: data.what, columns: known.map((c) => c.name.slice(0, 80)).slice(0, 40), measures: measures(data).map((m) => m.name.slice(0, 80)).slice(0, 40) }).then((x) => x.q ?? x.text ?? null, () => null);
      if (n !== turn.current) return;
      const second = said ? reply(store, scenario, data, said, mine ? (own ? "own" : null) : plan) : null;
      // Something it only understood may look, but never act.
      if (second && !second.lost && !second.act) got = { ...second, steps: [{ doing: "Work out what you mean", tool: null, found: `I read it as: ${said}` }, ...second.steps], guessed: true };
      else if (ne) got = { ...got, say: second?.act ? BUTTON : SORRY };
      setLog((l) => l.map((x) => (x.id === n ? { ...x, got } : x)));
    }
    // Translated while the steps are shown. If a figure went missing on the way, the English answer stays.
    const put = ne && !nepali(got.say) ? call<{ text: string | null }>("POST", "nepali", { say: got.say }).then((x) => x.text, () => null) : null;
    for (let i = 0; i < got.steps.length; i++) {
      await wait(pace * 480);
      if (n !== turn.current) return;
      at(i + 1);
    }
    await wait(pace * 200);
    const text = await put;
    if (n !== turn.current) return;
    if (text) { got = { ...got, say: text, nepali: true, steps: [...got.steps, { doing: "Say it in Nepali", tool: null, found: `In English: ${got.say}` }] }; setLog((l) => l.map((x) => (x.id === n ? { ...x, got } : x))); }
    const a = got.act, c = got.tested;
    if (a?.kind === "receive") receive(a.payout);
    if (a?.kind === "order") order();
    if (a?.kind === "restart") restart();
    // A what-if the page can show stays on it, with a way back.
    if (c?.payout_arrives_on || c?.cancelled) imagine({ ...(c.payout_arrives_on ? { payoutOn: c.payout_arrives_on } : {}), ...(c.cancelled ? { cancelled: { ...scenario.cancelled, ...c.cancelled } } : {}) });
    at(got.steps.length + 1);
    if (aloud) void speak(got.say);
    return got.say;
  };

  return (
    <Context value={{
      today, waiting, setWaiting, home, enter, park, nameShop, signOut, leave, setKey: (key) => setHome((h) => h && { ...h, key }), space, data, busy, openSample, openFile, openOwn, booked, addFile, paper, settle, rename, remove, view, setView, span, setSpan, look, landed, log, ask, clear, talks, talk, openTalk, dropTalk, nameTalk, pins, pin, chat, setChat, calling, setCalling, side, setSide, signing, setSigning,
      plan, saved, store, scenario, now, pieces, guess: now.room > now.firm, edit: (f) => { dismiss(); setStore(f); }, act, imagine, receive, order, arrive, restart, says, tell, dismiss,
    }}>{children}</Context>
  );
}
