import { toCsv } from "./csv.ts";

/**
 * A business's own sales, entered line by line. Nothing counts until someone who may approve it has done so, nothing is ever
 * deleted, and every step is written to a history that only grows. These are the rules for who may do what. Supabase
 * enforces the same ones in supabase/migrations, and the same tests run against both.
 */
export type Sale = { day: string; item: string; /** How it was sold, or "". */ way: string; units: number; /** Rupees for one. */ each: number };
export type Role = "owner" | "manager" | "staff";
export type Who = { id: string; name: string; role: Role };
export type State = "waiting" | "back" | "approved" | "removed";
/** A change to an approved sale that still has to be approved. Without a sale, it asks to remove it. */
export type Wish = { sale: Sale | null; why: string; by: string; name: string };
export type Entry = { id: string; no: number; state: State; sale: Sale; wish: Wish | null; by: string; name: string; at: number; /** Goes up with every step, so two people can't overwrite each other. */ step: number; /** The photo it was read from. */ bill: string | null };
export type What = "edit" | "approve" | "back" | "correct" | "remove" | "reopen";
export type Snap = Pick<Entry, "state" | "sale" | "wish">;
/** One line of the history. */
export type Event = { id: number; entry: string; no: number; name: string; what: What | "add"; why: string; before: Snap | null; after: Snap; at: number };
export type Person = Who & { email: string; since: number };
export type Counts = Record<State, number> & { /** Entries with something to approve. */ todo: number };
export type Book = { entries: Entry[]; counts: Counts; /** Whether there are older ones. */ more: boolean };
export const RECORDS = "records", RECORDS_NAME = "Sales records", PAGE = 100, MOST_AT_ONCE = 200;
export const judges = (r: Role) => r !== "staff";
export const total = (s: Sale) => Math.round(s.units * s.each);

export class Not extends Error { status: number; constructor(message: string, status = 400) { super(message); this.status = status; } }
const words = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");
export const reasonOf = (s: unknown) => words(s, 200);
const real = (d: string) => /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
/** A sale as typed, tidied, or a plain reason why not. */
export function saleOf(a: unknown, today: string): Sale {
  const s = (a && typeof a === "object" ? a : {}) as Record<string, unknown>, day = String(s.day ?? ""), item = words(s.item, 80), way = words(s.way, 40);
  const num = (x: unknown) => (typeof x === "number" ? x : typeof x === "string" && x.trim() ? Number(x.replace(/,/g, "")) : NaN), units = num(s.units), each = num(s.each);
  if (!real(day)) throw new Not("Pick the day it was sold.");
  if (day > today) throw new Not("The day can't be in the future.");
  if (!item) throw new Not("What was sold?");
  if (!(units > 0) || units > 100_000 || Math.abs(units * 1000 - Math.round(units * 1000)) > 1e-6) throw new Not("How many were sold? Use a number above 0.");
  if (!Number.isInteger(each) || each < 0 || each > 9_999_999) throw new Not("What was the price for one? Use whole rupees.");
  return { day, item, way, units, each };
}

export const FROM_BILL = "It came with a bill photo", seenAs = (no: number) => `This photo was already added, as sale ${no}.`;
export const LATE = "Someone else changed this a moment ago. Look at it again first.";
/** What an entry becomes, or a plain reason why this person can't do that. */
export function step(e: Entry, who: Who, what: What, a: { sale?: Sale | null; why?: string }): Entry {
  const judge = judges(who.role), own = e.by === who.id, why = a.why ?? "", next = (x: Partial<Entry>): Entry => ({ ...e, ...x, step: e.step + 1 }), no = (t: string, status = 409): never => { throw new Not(t, status); };
  if (!judge && !own) no("You can only change what you added.", 403);
  if (what === "edit") {
    if (e.state !== "waiting" && e.state !== "back") no("This is already decided. Ask for a correction instead.");
    return next({ sale: a.sale!, state: "waiting" });
  }
  if (what === "approve") {
    if (!judge) no("Only the owner or a manager can approve.", 403);
    if (who.role !== "owner" && (e.wish ? e.wish.by : e.by) === who.id) no("Someone else has to approve what you added.", 403);
    if (e.wish) return next(e.wish.sale ? { sale: e.wish.sale, wish: null } : { state: "removed", wish: null });
    if (e.state !== "waiting") no("There is nothing to approve here.");
    return next({ state: "approved" });
  }
  if (what === "back") {
    if (!judge) no("Only the owner or a manager can send it back.", 403);
    if (!why) no("Say what needs fixing.", 400);
    if (e.wish) return next({ wish: null });
    if (e.state !== "waiting") no("There is nothing to send back here.");
    return next({ state: "back" });
  }
  if (what === "reopen") {
    if (!judge) no("Only the owner or a manager can do that.", 403);
    if (e.state === "waiting" || e.wish) no("This is already waiting.");
    return next({ state: "waiting" });
  }
  if (what === "remove" && (e.state === "waiting" || e.state === "back")) return next({ state: "removed" });
  // Only approved sales are left: those count, so changing one needs a reason, and approval unless the owner does it.
  if (e.state !== "approved") no("This sale is removed.");
  if (e.wish) no("A change to this sale is already waiting.");
  if (!why) no(what === "remove" ? "Say why it should be removed." : "Say what was wrong.", 400);
  const sale = what === "correct" ? a.sale! : null;
  if (who.role === "owner") return next(sale ? { sale } : { state: "removed" });
  return next({ wish: { sale, why, by: who.id, name: who.name } });
}
export const snap = (e: Entry): Snap => ({ state: e.state, sale: e.sale, wish: e.wish });

/** Approved sales as the table every chart, answer and AI reads. */
export const salesCsv = (l: Sale[]) => toCsv([["Date", "Item", "Sold through", "Quantity", "Price", "Sales"], ...l.map((s) => [s.day, s.item, s.way || "Not said", s.units, `Rs. ${s.each}`, `Rs. ${total(s)}`])]);
/** Whether there is enough to compare: ten approved sales, and an item or a way of selling that repeats. */
export const ENOUGH_SALES = 10;
export const enough = (n: number, items: number, ways: number) => n >= ENOUGH_SALES && [items, ways].some((d) => d >= 2 && d <= Math.max(12, n / 2));

/** What the app sends, checked before it reaches either database. */
export type Act = { on: { id: string; step: number }[]; what: What; sale: Sale | null; why: string };
const WHATS: What[] = ["edit", "approve", "back", "correct", "remove", "reopen"], obj = (a: unknown) => (a && typeof a === "object" ? a : {}) as Record<string, unknown>;
export function salesOf(a: unknown, today: string): Sale[] {
  const l = obj(a).sales;
  if (!Array.isArray(l) || !l.length) throw new Not("There is nothing to add.");
  if (l.length > MOST_AT_ONCE) throw new Not(`Add ${MOST_AT_ONCE} sales at a time at most.`);
  return l.map((s, i) => { try { return saleOf(s, today); } catch (e) { throw l.length > 1 ? new Not(`Line ${i + 1}: ${(e as Error).message}`) : e; } });
}
export function actOf(a: unknown, today: string): Act {
  const o = obj(a), what = o.what as What, on = (Array.isArray(o.on) ? o.on : []).map((x) => ({ id: String(obj(x).id ?? ""), step: Number(obj(x).step) }));
  if (!WHATS.includes(what) || !on.length || on.length > MOST_AT_ONCE || on.some((x) => !/^[0-9a-f-]{36}$/i.test(x.id) || !Number.isInteger(x.step))) throw new Not("That request could not be read.");
  if ((what === "edit" || what === "correct") && on.length > 1) throw new Not("Change one sale at a time.");
  return { on, what, sale: what === "edit" || what === "correct" ? saleOf(o.sale, today) : null, why: reasonOf(o.why) };
}
export function personOf(a: unknown): { name: string; role: "manager" | "staff" } {
  const name = words(obj(a).name, 40), role = obj(a).role === "manager" ? "manager" : "staff";
  if (!name) throw new Not("What is their name?");
  if (/^owner$/i.test(name)) throw new Not("Use their own name, so the history shows who did what.");
  return { name, role };
}

/** What someone did, in words. */
export function told(e: Event): string {
  const asked = e.before?.wish, gone = asked && !asked.sale;
  if (e.what === "add") return `${e.after.state === "approved" ? "added it, and it counts" : "added it"}${e.why ? `. ${e.why}` : ""}`;
  if (e.what === "edit") return "changed it";
  if (e.what === "approve") return asked ? (gone ? "approved removing it" : "approved the change") : "approved it";
  if (e.what === "back") return asked ? (gone ? "said no to removing it" : "said no to the change") : "sent it back";
  if (e.what === "correct") return e.after.wish ? "asked to change it" : "corrected it";
  if (e.what === "remove") return e.after.wish ? "asked to remove it" : "removed it";
  return "put it back to waiting";
}
const FIELDS: [keyof Sale, string][] = [["day", "Day"], ["item", "Item"], ["way", "Sold through"], ["units", "Quantity"], ["each", "Price for one"]];
/** The fields that differ, with the old and the new value. */
export const differs = (a: Sale, b: Sale) => FIELDS.filter(([k]) => a[k] !== b[k]).map(([k, name]) => ({ key: k, name, was: a[k], now: b[k] }));
