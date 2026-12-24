"use client";

import { learn } from "@/lib/ahead";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import type { Answer } from "@/lib/agent";
import { findings, groupsOf, measures, readTable, type Table, type View } from "@/lib/data";
import type { Span } from "@/lib/board";
import { decide, owed, type Decision, type Payout, type Scenario, type Store } from "@/lib/engine";
import { count, rs } from "@/lib/format";
import { reply } from "@/lib/reply";
import { sampleStore } from "@/lib/sample";
import { SHOPS, shopTable, type ShopId } from "@/lib/shops";
import { blankStore } from "@/lib/tools";
import type { FileInfo, Home } from "@/lib/home";
import { speak } from "./voice";

const PLAIN: Scenario = { payoutOn: null, cancelled: {} };
type Say = { id: number; text: string; undo?: () => void; bad?: boolean };
/** What is open: a made-up shop, or one of the owner's own files. An id of null is a file that is not saved. */
export type Space = { sample: ShopId } | { sample?: undefined; file: string | null };
/** One question, the steps taken so far, and what came back. */
export type Asked = { id: number; q: string; got: Answer; done: number; /** The table it was asked about. */ table: Table | null };
type Shop = {
  /** Who is signed in, with their files and key. Null means nobody. */
  home: Home | null; enter: (path: "account" | "session", a: Record<string, string>) => Promise<string | void>; signOut: () => Promise<void>; leave: (password: string) => Promise<void>; setKey: (ending: string | null) => void;
  space: Space; data: Table | null; busy: boolean; openSample: (id: ShopId) => void; openFile: (id: string) => Promise<void>; openOwn: () => void;
  addFile: (f?: File) => Promise<void>; rename: (f: FileInfo, name: string) => Promise<void>; remove: (f: FileInfo) => Promise<void>;
  /** What the dashboard shows, and which days of it. */
  view: View | null; setView: (v: View) => void; span: Span | null; setSpan: (s: Span | null) => void;
  /** Puts an answer or a finding on the dashboard and brings it into sight. `landed` is true once after that. */
  look: (v: View) => void; landed: () => boolean;
  log: Asked[]; ask: (q: string, aloud?: boolean) => Promise<void>; clear: () => void; /** The chat, where it opens over the page. */ chat: boolean; setChat: (on: boolean) => void; /** Where the chat sits: along the bottom, or beside the page. */ side: boolean; setSide: (on: boolean) => void; /** The sign-in window: for a new shop, for one coming back, or closed. */ signing: "" | "new" | "back"; setSigning: (as: "" | "new" | "back") => void;
  /** The cash plan of whatever is open. `plan` is null where there is none to show. */
  plan: "sample" | "own" | null; saved: "" | "saving" | "saved" | "failed"; store: Store; scenario: Scenario; now: Decision; pieces: number; guess: boolean;
  /** A quiet change, such as typing in a field. */
  edit: (f: (s: Store) => Store) => void;
  /** A change that says what it did and can be undone. */
  act: (text: string, f: (s: Store) => Store, clear?: Partial<Scenario>) => void;
  imagine: (s: Partial<Scenario>) => void; receive: (p: Payout) => void; order: () => void; arrive: () => void; restart: () => void;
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
/** A table opens on its main number, split the way that shows the most. */
const first = (t: Table): View => {
  const m = measures(t)[0], f = findings(t).find((x) => x.view.and && x.view.by !== m.column)?.view, g = groupsOf(t).filter((c) => c.kind === "group");
  return { measure: m.key, by: f?.by ?? g[0].name, ...(f?.and ? { and: f.and } : {}) };
};

export function Provider({ start, today, children }: { start: Home | null; today: string; children: React.ReactNode }) {
  const router = useRouter(), path = usePathname(), named = useSearchParams().get("shop"), wanted = SHOPS.find((s) => s.id === named)?.id;
  const [home, setHome] = useState(start), [space, setSpace] = useState<Space>(() => (wanted || !start ? { sample: wanted ?? "cafe" } : { file: start.files[0]?.id ?? null }));
  const [data, setData] = useState<Table | null>(() => (space.sample ? shopTable(space.sample) : null)), [view, setView] = useState<View | null>(() => (data ? first(data) : null));
  const [busy, setBusy] = useState(!space.sample && !!space.file), [log, setLog] = useState<Asked[]>([]), [chat, setChat] = useState(false), [span, setSpan] = useState<Span | null>(null), [signing, setSigning] = useState<Shop["signing"]>(""), [says, setSays] = useState<Say | null>(null);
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
  const clear = () => { turn.current++; setLog([]); };
  const look = (v: View) => { jump.current = true; setSpan(null); setView({ ...v }); setChat(false); if (here.current !== "/shop") router.push("/shop"); };
  const landed = () => { const was = jump.current; jump.current = false; return was; };
  const show = (s: Space, t: Table | null) => { load.current++; clear(); setScenario(PLAIN); setSpan(null); setSpace(s); setData(t); setView(t && first(t)); setBusy(false); };
  const openSample = (id: ShopId) => show({ sample: id }, shopTable(id));
  const openFile = async (id: string) => {
    show({ file: id }, null);
    setBusy(true);
    const n = load.current;
    try { const f = await call<FileInfo & { csv: string }>("GET", `files/${id}`); if (n === load.current) show({ file: id }, readTable(f.csv, f.name)); } catch (e) { if (n === load.current) { setBusy(false); oops(e); } }
  };
  const openOwn = () => { const f = home?.files[0]; if (f) void openFile(f.id); else if (draft.current) show({ file: null }, readTable(draft.current.csv, draft.current.name)); else show({ file: null }, null); };
  const boot = useRef(() => { if (!space.sample && space.file) void openFile(space.file); });
  useEffect(() => { boot.current(); }, []);

  const keep = async (d: { name: string; csv: string }) => { const f = await call<FileInfo>("POST", "files", d); setHome((h) => h && { ...h, files: [f, ...h.files] }); draft.current = null; return f; };
  const addFile = async (f?: File) => {
    if (!f) return;
    dismiss();
    try {
      if (f.size > 10_000_000) throw new Error("This file is over 10 MB. Export a shorter period and try again.");
      if (/\.xlsx?$/i.test(f.name)) throw new Error("This is an Excel file. In Excel, choose Save as and pick CSV, then try again.");
      const d = { name: f.name.replace(/\.[^.]+$/, ""), csv: await f.text() }, t = readTable(d.csv, d.name);
      if (home) { const got = await keep(d); show({ file: got.id }, { ...t, name: got.name }); tell(`${got.name} is saved in your account.`); } else { draft.current = d; show({ file: null }, t); }
      if (here.current !== "/shop" && here.current !== "/shop/dimensions") router.push("/shop");
    } catch (e) { oops(e); }
  };
  const enter: Shop["enter"] = async (where, a) => {
    const got = await call<Home | { confirm: string }>("POST", where, a), d = draft.current;
    if ("confirm" in got) return got.confirm;
    const h = got;
    kept.current = h.plan && { ...h.plan, today };
    // What was filled in before signing in is kept, unless this shop already has a plan.
    if (kept.current) setOwn(kept.current); else if (own) setOwn({ ...own, shop: h.user.shop });
    setHome(h);
    setSigning("");
    if (d) { try { const f = await keep(d); show({ file: f.id }, readTable(d.csv, f.name)); tell(`${f.name} is saved in your account.`); } catch (e) { oops(e); } } else if (h.files[0]) void openFile(h.files[0].id); else show({ file: null }, null);
  };
  const out = () => { kept.current = null; draft.current = null; setHome(null); setOwn(null); setSaved(""); openSample("cafe"); router.push("/shop"); };
  const signOut = async () => { try { if (own && own !== kept.current) await call("PUT", "plan", own); await call("DELETE", "session"); out(); } catch (e) { oops(e); } };
  const leave = async (password: string) => { await call("DELETE", "account", { password }); out(); tell("Your account and everything in it are deleted."); };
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
  const receive = (p: Payout) => act(`${rs(owed(p))} from ${p.courier} is now in your cash.`, (s) => ({ ...s, cash: s.cash + owed(p), payouts: s.payouts.map((x) => (x.id === p.id ? { ...x, received: x.received + owed(x) } : x)) }), { payoutOn: null });
  const order = () => act(`${count(pieces, "piece")} marked as ordered.`, (s) => ({ ...s, committed: Object.fromEntries(now.lines.filter((l) => l.total).map((l) => [l.product.sku, l.total])) }));
  /** The stock is here and paid for: it goes on the shelf and the money leaves the till. */
  const arrive = () => act("Your order is on the shelf, and its cost has left your cash.", (s) => ({ ...s, cash: Math.max(0, s.cash - now.committedSpend), products: s.products.map((p) => ({ ...p, stock: (p.stock ?? 0) + (s.committed[p.sku] ?? 0) })), committed: {} }));
  const restart = () => act("The sample is back to the start.", sampleStore, PLAIN);

  const ask = async (q: string, aloud?: boolean) => {
    const answer = () => reply(store, scenario, data, q, mine ? (own ? "own" : null) : plan), n = ++turn.current, pace = calm() ? 0 : 1, at = (done: number) => setLog((l) => l.map((x) => (x.id === n ? { ...x, done } : x)));
    let got = answer();
    dismiss();
    setLog((l) => [...l.filter((x) => x.done > x.got.steps.length), { id: n, q, got, done: 0, table: data }]);
    setChat(true);
    // A forecast may be waiting for the trained model. Answer once, with whichever won, and never keep someone waiting long.
    if (await Promise.race([learn(), wait(3000).then(() => false)])) { got = answer(); setLog((l) => l.map((x) => (x.id === n ? { ...x, got } : x))); }
    if (n !== turn.current) return;
    for (let i = 0; i < got.steps.length; i++) {
      await wait(pace * 480);
      if (n !== turn.current) return;
      at(i + 1);
    }
    await wait(pace * 200);
    if (n !== turn.current) return;
    const a = got.act, c = got.tested;
    if (a?.kind === "receive") receive(a.payout);
    if (a?.kind === "order") order();
    if (a?.kind === "restart") restart();
    // A what-if the page can show stays on it, with a way back.
    if (c?.payout_arrives_on || c?.cancelled) imagine({ ...(c.payout_arrives_on ? { payoutOn: c.payout_arrives_on } : {}), ...(c.cancelled ? { cancelled: { ...scenario.cancelled, ...c.cancelled } } : {}) });
    at(got.steps.length + 1);
    if (aloud) speak(got.say);
  };

  return (
    <Context value={{
      home, enter, signOut, leave, setKey: (key) => setHome((h) => h && { ...h, key }), space, data, busy, openSample, openFile, openOwn, addFile, rename, remove, view, setView, span, setSpan, look, landed, log, ask, clear, chat, setChat, side, setSide, signing, setSigning,
      plan, saved, store, scenario, now, pieces, guess: now.room > now.firm, edit: (f) => { dismiss(); setStore(f); }, act, imagine, receive, order, arrive, restart, says, tell, dismiss,
    }}>{children}</Context>
  );
}
