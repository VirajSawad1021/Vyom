import { randomBytes, randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import { enough, FROM_BILL, LATE, Not, PAGE, seenAs, snap, step, type Book, type Counts, type Entry, type Event, type Person, type Role, type Sale, type Snap, type State, type What, type Who, type Wish } from "../lib/records.ts";

/**
 * A business's sales records, its history and its team, in the SQLite file. The two triggers are the lock on the history: the
 * database itself refuses to change or delete a line of it. Only deleting the whole business takes its history along.
 */
export const BOOK_TABLES = `
  CREATE TABLE IF NOT EXISTS team (user TEXT PRIMARY KEY REFERENCES users ON DELETE CASCADE, shop TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('manager', 'staff')), since INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS invites (code TEXT PRIMARY KEY, shop TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, role TEXT NOT NULL CHECK (role IN ('manager', 'staff')), ends INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS bills (id TEXT PRIMARY KEY, shop TEXT NOT NULL REFERENCES users ON DELETE CASCADE, mark TEXT NOT NULL, photo TEXT NOT NULL, by TEXT NOT NULL, at INTEGER NOT NULL, UNIQUE (shop, mark)) STRICT;
  CREATE TRIGGER IF NOT EXISTS bills_fixed BEFORE UPDATE ON bills BEGIN SELECT RAISE(ABORT, 'A bill photo can not be changed.'); END;
  CREATE TRIGGER IF NOT EXISTS bills_kept BEFORE DELETE ON bills WHEN EXISTS (SELECT 1 FROM users WHERE id = OLD.shop) BEGIN SELECT RAISE(ABORT, 'A bill photo can not be deleted.'); END;
  CREATE TABLE IF NOT EXISTS records (id TEXT PRIMARY KEY, shop TEXT NOT NULL REFERENCES users ON DELETE CASCADE, no INTEGER NOT NULL, state TEXT NOT NULL CHECK (state IN ('waiting', 'back', 'approved', 'removed')), sale TEXT NOT NULL, wish TEXT, by TEXT NOT NULL, name TEXT NOT NULL, at INTEGER NOT NULL, step INTEGER NOT NULL, bill TEXT REFERENCES bills, UNIQUE (shop, no)) STRICT;
  CREATE INDEX IF NOT EXISTS records_bill ON records (bill);
  CREATE INDEX IF NOT EXISTS records_state ON records (shop, state, no);
  CREATE TABLE IF NOT EXISTS history (id INTEGER PRIMARY KEY AUTOINCREMENT, shop TEXT NOT NULL REFERENCES users ON DELETE CASCADE, entry TEXT NOT NULL, no INTEGER NOT NULL, by TEXT NOT NULL, name TEXT NOT NULL, what TEXT NOT NULL, why TEXT NOT NULL, before TEXT, after TEXT NOT NULL, at INTEGER NOT NULL) STRICT;
  CREATE INDEX IF NOT EXISTS history_shop ON history (shop, id);
  CREATE INDEX IF NOT EXISTS history_entry ON history (entry, id);
  CREATE TRIGGER IF NOT EXISTS history_fixed BEFORE UPDATE ON history BEGIN SELECT RAISE(ABORT, 'The history can not be changed.'); END;
  CREATE TRIGGER IF NOT EXISTS history_kept BEFORE DELETE ON history WHEN EXISTS (SELECT 1 FROM users WHERE id = OLD.shop) BEGIN SELECT RAISE(ABORT, 'The history can not be deleted.'); END;`;

type Cell = string | number | null;
type Tools = { one: <T>(sql: string, ...a: Cell[]) => T | undefined; all: <T>(sql: string, ...a: Cell[]) => T[]; run: (sql: string, ...a: Cell[]) => number; now: () => number; hash: (s: string) => string };
type Kept = Omit<Entry, "sale" | "wish"> & { sale: string; wish: string | null };
/** Somebody at a business: who they are, and which business. */
export type At = Who & { owner: string };
export const WEEK_MS = 7 * 864e5, MOST_PEOPLE = 50;
/** Easy to read out and type: no 0 or O, no 1 or I. */
export const newCode = () => { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; return [...randomBytes(10)].map((b, i) => (i === 5 ? "-" : "") + A[b % 32]).join(""); };
export const codeOf = (s: unknown) => String(s ?? "").toUpperCase().replace(/[^A-Z2-9]/g, "");
export const NO_CODE = "That code doesn't work. Ask the owner for a new one.";

export function bookOf(db: DatabaseSync, { one, all, run, now, hash }: Tools) {
  const COLS = "id, no, state, sale, wish, by, name, at, step, bill", open = (r: Kept): Entry => ({ ...r, sale: JSON.parse(r.sale) as Sale, wish: r.wish ? (JSON.parse(r.wish) as Wish) : null });
  /** All of it happens, or none of it. */
  const whole = <T>(work: () => T): T => { db.exec("BEGIN IMMEDIATE"); try { const got = work(); db.exec("COMMIT"); return got; } catch (e) { db.exec("ROLLBACK"); throw e; } };
  const note = (u: At, e: Entry, what: What | "add", why: string, before: Snap | null) => run("INSERT INTO history (shop, entry, no, by, name, what, why, before, after, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)", u.owner, e.id, e.no, u.id, u.name, what, why, before && JSON.stringify(before), JSON.stringify(snap(e)), now());
  /** Staff see what they added. The owner and managers see everything. */
  const seen = (u: At) => (u.role === "staff" ? { sql: "shop = ? AND by = ?", args: [u.owner, u.id] } : { sql: "shop = ?", args: [u.owner] });
  const owns = (u: At) => { if (u.role !== "owner") throw new Not("Only the owner can do that.", 403); };
  const get = (u: At, id: string) => { const s = seen(u), r = one<Kept>(`SELECT ${COLS} FROM records WHERE id = ? AND ${s.sql}`, id, ...s.args); if (!r) throw new Not("That sale is not here.", 404); return open(r); };
  const invite = (code: unknown) => { const i = one<{ shop: string; name: string; role: Role }>("SELECT shop, name, role FROM invites WHERE code = ? AND ends > ?", hash(codeOf(code)), now()); if (!i) throw new Not(NO_CODE); return i; };
  /** The sale a photo already belongs to. A removed sale gives its photo free again. */
  const seenBill = (u: At, photo: string) => one<{ no: number }>("SELECT min(r.no) no FROM bills b JOIN records r ON r.bill = b.id WHERE b.shop = ? AND b.mark = ? AND r.state <> 'removed'", u.owner, hash(photo))?.no ?? null;
  return {
    whole, invite, seenBill,
    photo(u: At, bill: string): string { const s = seen(u), r = one<{ photo: string }>(`SELECT photo FROM bills WHERE id = (SELECT bill FROM records WHERE bill = ? AND ${s.sql} LIMIT 1)`, bill, ...s.args); if (!r) throw new Not("That photo is not here.", 404); return r.photo; },
    join(user: string, code: unknown) { const i = invite(code); run("DELETE FROM invites WHERE code = ?", hash(codeOf(code))); run("INSERT INTO team VALUES (?, ?, ?, ?, ?)", user, i.shop, i.name, i.role, now()); },
    list(u: At, a: { state?: State | "todo"; before?: number } = {}): Book {
      const s = seen(u), n = Object.fromEntries(all<{ state: State; n: number }>(`SELECT state, count(*) n FROM records WHERE ${s.sql} GROUP BY state`, ...s.args).map((x) => [x.state, x.n])), wishes = one<{ n: number }>(`SELECT count(*) n FROM records WHERE ${s.sql} AND wish IS NOT NULL`, ...s.args)!.n;
      const pick = a.state === "todo" ? "AND (state = 'waiting' OR wish IS NOT NULL)" : a.state ? "AND state = ?" : "", rows = all<Kept>(`SELECT ${COLS} FROM records WHERE ${s.sql} ${pick} AND no < ? ORDER BY no DESC LIMIT ?`, ...s.args, ...(a.state && a.state !== "todo" ? [a.state] : []), a.before ?? Number.MAX_SAFE_INTEGER, PAGE + 1);
      const counts: Counts = { waiting: 0, back: 0, approved: 0, removed: 0, ...n, todo: (n.waiting ?? 0) + wishes };
      return { entries: rows.slice(0, PAGE).map(open), counts, more: rows.length > PAGE };
    },
    add: (u: At, sales: Sale[], photo?: string | null): Entry[] => whole(() => {
      let bill: string | null = null;
      if (photo) {
        const was = seenBill(u, photo);
        if (was) throw new Not(seenAs(was), 409);
        run("INSERT INTO bills VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING", randomUUID(), u.owner, hash(photo), photo, u.id, now());
        bill = one<{ id: string }>("SELECT id FROM bills WHERE shop = ? AND mark = ?", u.owner, hash(photo))!.id;
      }
      let no = one<{ n: number }>("SELECT coalesce(max(no), 0) n FROM records WHERE shop = ?", u.owner)!.n;
      return sales.map((sale) => {
        // The owner decides anyway, so what they add counts at once. The history still says who added it.
        const e: Entry = { id: randomUUID(), no: ++no, state: u.role === "owner" ? "approved" : "waiting", sale, wish: null, by: u.id, name: u.name, at: now(), step: 1, bill };
        run(`INSERT INTO records (shop, ${COLS}) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, u.owner, e.id, e.no, e.state, JSON.stringify(sale), null, e.by, e.name, e.at, e.step, bill);
        note(u, e, "add", bill ? FROM_BILL : "", null);
        return e;
      });
    }),
    act: (u: At, on: { id: string; step: number }[], what: What, a: { sale?: Sale | null; why?: string }): Entry[] => whole(() => on.map((o) => {
      const e = get(u, o.id);
      if (e.step !== o.step) throw new Not(LATE, 409);
      const to = step(e, u, what, a);
      run("UPDATE records SET state = ?, sale = ?, wish = ?, step = ? WHERE id = ?", to.state, JSON.stringify(to.sale), to.wish && JSON.stringify(to.wish), to.step, e.id);
      note(u, to, what, a.why ?? "", snap(e));
      return to;
    })),
    history(u: At, a: { entry?: string; before?: number } = {}): { events: Event[]; more: boolean } {
      if (a.entry) get(u, a.entry); else if (u.role === "staff") throw new Not("Only the owner or a manager can see the whole history.", 403);
      const rows = all<Omit<Event, "before" | "after"> & { before: string | null; after: string }>(`SELECT id, entry, no, name, what, why, before, after, at FROM history WHERE shop = ? ${a.entry ? "AND entry = ?" : ""} AND id < ? ORDER BY id DESC LIMIT ?`, u.owner, ...(a.entry ? [a.entry] : []), a.before ?? Number.MAX_SAFE_INTEGER, PAGE + 1);
      return { events: rows.slice(0, PAGE).map((r) => ({ ...r, before: r.before ? JSON.parse(r.before) : null, after: JSON.parse(r.after) })), more: rows.length > PAGE };
    },
    /** How many sales count, and when that last changed. Null while there is too little to compare. */
    file(owner: string) {
      const r = one<{ n: number; items: number; ways: number }>("SELECT count(*) n, count(DISTINCT sale ->> 'item') items, count(DISTINCT sale ->> 'way') ways FROM records WHERE shop = ? AND state = 'approved'", owner)!;
      return enough(r.n, r.items, r.ways) ? { rows: r.n, added: one<{ at: number }>("SELECT max(at) at FROM history WHERE shop = ?", owner)!.at } : null;
    },
    sales: (owner: string): Sale[] => all<{ sale: string }>("SELECT sale FROM (SELECT sale, no FROM records WHERE shop = ? AND state = 'approved' ORDER BY no DESC LIMIT 50000) ORDER BY no", owner).map((r) => JSON.parse(r.sale) as Sale),
    people(u: At): Person[] { owns(u); return all<Person>("SELECT u.id, u.email, t.name, t.role, t.since FROM team t JOIN users u ON u.id = t.user WHERE t.shop = ? ORDER BY t.since", u.owner).map((p) => ({ ...p })); },
    /** A code that lets one person join, once, within a week. Only a scrambled version is kept. */
    ask(u: At, name: string, role: Role): string {
      owns(u);
      run("DELETE FROM invites WHERE ends < ?", now());
      if (one<{ n: number }>("SELECT (SELECT count(*) FROM team WHERE shop = ?) + (SELECT count(*) FROM invites WHERE shop = ?) n", u.owner, u.owner)!.n >= MOST_PEOPLE) throw new Not(`A team can have ${MOST_PEOPLE} people.`);
      const code = newCode();
      run("INSERT INTO invites VALUES (?, ?, ?, ?, ?)", hash(codeOf(code)), u.owner, name, role, now() + WEEK_MS);
      return code;
    },
    /** Takes away someone's sign-in. What they added and did stays. */
    drop(u: At, person: string) { owns(u); if (!run("DELETE FROM users WHERE id = (SELECT user FROM team WHERE user = ? AND shop = ?)", person, u.owner)) throw new Not("That person is not on your team.", 404); },
  };
}
