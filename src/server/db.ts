import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { readTable } from "../lib/data.ts";
import type { Store } from "../lib/engine.ts";
import type { FileInfo, Home } from "../lib/home.ts";
import { Not } from "../lib/records.ts";
import { bookOf, BOOK_TABLES } from "./book.ts";
import { planShape } from "./plan.ts";
import type { Who } from "../lib/records.ts";

/**
 * Everything Vyom keeps, in one SQLite file on this computer. Used when Supabase is not set up, so the app also works offline. Passwords, session tokens and AI keys are never
 * stored as they are: only a scrypt or SHA-256 hash of them. Every read and write is limited to one account.
 */
/** `owner` is the account the business belongs to. For the owner it is their own id. */
export type User = Who & { email: string; shop: string; owner: string };
export type { FileInfo, Home };
/** A problem the person can fix, with the status to answer with. */
export { Not as Refusal };
const Refusal = Not;

const TABLES = `
  CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE, shop TEXT NOT NULL, salt TEXT NOT NULL, password TEXT NOT NULL, created INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, ends INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS files (id TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users ON DELETE CASCADE, name TEXT NOT NULL, rows INTEGER NOT NULL, csv TEXT NOT NULL, added INTEGER NOT NULL, removed INTEGER) STRICT;
  CREATE INDEX IF NOT EXISTS files_user ON files (user, added);
  CREATE TABLE IF NOT EXISTS plans (user TEXT PRIMARY KEY REFERENCES users ON DELETE CASCADE, plan TEXT NOT NULL, saved INTEGER NOT NULL) STRICT;
  CREATE TABLE IF NOT EXISTS keys (user TEXT PRIMARY KEY REFERENCES users ON DELETE CASCADE, key TEXT NOT NULL UNIQUE, ending TEXT NOT NULL, made INTEGER NOT NULL) STRICT;${BOOK_TABLES}`;
export const SESSION_DAYS = 30, MAX_FILE = 10_000_000, MAX_FILES = 50;
const DAY = 864e5, UNDO = 10 * 60_000, TRIES = 8, WAIT = 15 * 60_000;

const hash = (s: string) => createHash("sha256").update(s).digest("hex"), secret = () => randomBytes(32).toString("base64url");
const slow = (password: string, salt: string) => new Promise<Buffer>((ok, no) => scrypt(password.normalize("NFKC"), salt, 64, { N: 32768, r: 8, p: 1, maxmem: 96 * 1024 * 1024 }, (e, k) => (e ? no(e) : ok(k))));
export const clean = (s: unknown, max: number) => (typeof s === "string" ? s.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** The details of a new account, tidied, or a plain reason why not. */
export function checkNew(a: { email?: unknown; password?: unknown; shop?: unknown }) {
  const email = clean(a.email, 200).toLowerCase(), shop = clean(a.shop, 60), password = typeof a.password === "string" ? a.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Refusal("Check the email address. It should look like name@business.com.");
  if (!shop) throw new Refusal("What is your business called?");
  if (password.length < 8 || password.length > 200) throw new Refusal("Use a password of at least 8 characters.");
  return { email, shop, password };
}

export function openDb(path: string, now: () => number = Date.now) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000; PRAGMA secure_delete = ON; ${TABLES}`);
  const one = <T>(sql: string, ...a: (string | number | null)[]) => db.prepare(sql).get(...a) as T | undefined, all = <T>(sql: string, ...a: (string | number | null)[]) => db.prepare(sql).all(...a) as T[], run = (sql: string, ...a: (string | number | null)[]) => Number(db.prepare(sql).run(...a).changes);
  /** Wrong passwords by email, so nobody can keep guessing. */
  const wrong = new Map<string, { n: number; until: number }>();

  const start = (user: string) => { const token = secret(); run("DELETE FROM sessions WHERE ends < ?", now()); run("INSERT INTO sessions VALUES (?, ?, ?)", hash(token), user, now() + SESSION_DAYS * DAY); return token; };
  const check = async (email: string, password: unknown) => {
    const w = wrong.get(email), at = now();
    if (w && w.until > at && w.n >= TRIES) throw new Refusal("Too many wrong tries. Wait 15 minutes and try again.", 429);
    const u = one<{ id: string; salt: string; password: string }>("SELECT id, salt, password FROM users WHERE email = ?", email);
    // An unknown email takes as long as a wrong password, so the wait gives nothing away.
    const got = await slow(typeof password === "string" ? password.slice(0, 200) : "", u?.salt ?? "none");
    if (u && timingSafeEqual(got, Buffer.from(u.password, "hex"))) { wrong.delete(email); return u.id; }
    if (wrong.size > 5000) wrong.clear();
    const old = wrong.get(email);
    wrong.set(email, { n: old && old.until > at ? old.n + 1 : 1, until: at + WAIT });
    throw new Refusal("That email and password don't match.", 401);
  };
  const info = "id, name, rows, added", mine = "user = ? AND id = ? AND removed IS NULL";
  /** A removed file can be brought back for ten minutes. After that it is gone. */
  const sweep = () => run("DELETE FROM files WHERE removed < ?", now() - UNDO);

  const PERSON = "u.id, u.email, coalesce(o.shop, u.shop) shop, coalesce(t.shop, u.id) owner, coalesce(t.role, 'owner') role, coalesce(t.name, 'Owner') name", TEAM = "users u LEFT JOIN team t ON t.user = u.id LEFT JOIN users o ON o.id = t.shop";
  const book = bookOf(db, { one, all, run, now, hash });
  const files = (user: string) => { sweep(); return all<FileInfo>(`SELECT ${info} FROM files WHERE user = ? AND removed IS NULL ORDER BY added DESC, rowid DESC`, user).map((f) => ({ ...f })); };
  const plan = (user: string) => { const p = one<{ plan: string }>("SELECT plan FROM plans WHERE user = ?", user); return p ? (JSON.parse(p.plan) as Store) : null; };
  const api = {
    close: () => db.close(),
    /** For tests that try to get around the app. */
    raw: (sql: string) => db.exec(sql),
    async signUp(a: { email?: unknown; password?: unknown; shop?: unknown; join?: unknown }) {
      // Someone joining a team has a code instead of a business name.
      const invite = a.join === undefined ? null : book.invite(a.join), { email, shop, password } = checkNew(invite ? { ...a, shop: "-" } : a);
      const taken = () => { if (one("SELECT 1 FROM users WHERE email = ?", email)) throw new Refusal("There is already an account with this email. Sign in instead.", 409); };
      taken();
      const id = randomUUID(), salt = randomBytes(16).toString("hex"), key = (await slow(password, salt)).toString("hex");
      taken();
      book.whole(() => { run("INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)", id, email, shop, salt, key, now()); if (invite) book.join(id, a.join); });
      return start(id);
    },
    signIn: async (a: { email?: unknown; password?: unknown }) => start(await check(clean(a.email, 200).toLowerCase(), a.password)),
    signOut: (token: string) => run("DELETE FROM sessions WHERE token = ?", hash(token)),
    who(token: string | undefined): User | null { const u = token && one<User>(`SELECT ${PERSON} FROM ${TEAM} JOIN sessions s ON u.id = s.user WHERE s.token = ? AND s.ends > ?`, hash(token), now()); return u ? { ...u } : null; },
    /** Takes the account and everything in it. */
    nameShop(user: string, to: unknown) { const name = clean(to, 60); if (!name) throw new Refusal("Give your business a name."); run("UPDATE users SET shop = ? WHERE id = ?", name, user); },
    async leave(u: User, password: unknown) { await check(u.email, password); book.whole(() => { run("DELETE FROM users WHERE id IN (SELECT user FROM team WHERE shop = ?)", u.id); run("DELETE FROM users WHERE id = ?", u.id); }); db.exec("PRAGMA wal_checkpoint(TRUNCATE)"); },
    home: (u: User): Home => ({ user: { id: u.id, email: u.email, shop: u.shop, role: u.role, name: u.name }, files: files(u.id), plan: plan(u.id), key: one<{ ending: string }>("SELECT ending FROM keys WHERE user = ?", u.id)?.ending ?? null }),
    book,
    files,
    addFile(user: string, a: { name?: unknown; csv?: unknown }): FileInfo {
      const name = clean(a.name, 80) || "Sales", csv = typeof a.csv === "string" ? a.csv : "";
      if (csv.length > MAX_FILE) throw new Refusal("This file is over 10 MB. Export a shorter period and try again.", 413);
      if (files(user).length >= MAX_FILES) throw new Refusal(`You have ${MAX_FILES} files saved. Delete one to make room.`);
      let rows: number;
      try { rows = readTable(csv, name).rows.length; } catch (e) { throw new Refusal((e as Error).message); }
      const f = { id: randomUUID(), name, rows, added: now() };
      run("INSERT INTO files (id, user, name, rows, csv, added) VALUES (?, ?, ?, ?, ?, ?)", f.id, user, f.name, f.rows, csv, f.added);
      return f;
    },
    file(user: string, id: string) { const f = one<FileInfo & { csv: string }>(`SELECT ${info}, csv FROM files WHERE ${mine}`, user, id); if (!f) throw new Refusal("That file is not here any more.", 404); return { ...f }; },
    rename(user: string, id: string, name: unknown) { const n = clean(name, 80); if (!n) throw new Refusal("Give the file a name."); if (!run(`UPDATE files SET name = ? WHERE ${mine}`, n, user, id)) throw new Refusal("That file is not here any more.", 404); },
    remove(user: string, id: string) { if (!run(`UPDATE files SET removed = ? WHERE ${mine}`, now(), user, id)) throw new Refusal("That file is not here any more.", 404); },
    restore(user: string, id: string) { sweep(); if (!run("UPDATE files SET removed = NULL WHERE user = ? AND id = ?", user, id)) throw new Refusal("That file is gone for good.", 404); },
    plan,
    savePlan(user: string, p: unknown) { const ok = planShape.safeParse(p); if (!ok.success) throw new Refusal("That cash plan could not be read."); run("INSERT INTO plans VALUES (?, ?, ?) ON CONFLICT (user) DO UPDATE SET plan = excluded.plan, saved = excluded.saved", user, JSON.stringify(ok.data), now()); },
    /** The key is shown once. Making a new one stops the old one. */
    makeKey(user: string) { const key = `vyom_${secret()}`; run("INSERT INTO keys VALUES (?, ?, ?, ?) ON CONFLICT (user) DO UPDATE SET key = excluded.key, ending = excluded.ending, made = excluded.made", user, hash(key), key.slice(-4), now()); return key; },
    dropKey: (user: string) => run("DELETE FROM keys WHERE user = ?", user),
    whoseKey(key: string): User | null { const u = one<User>(`SELECT ${PERSON} FROM ${TEAM} JOIN keys k ON u.id = k.user WHERE k.key = ?`, hash(key)); return u ? { ...u } : null; },
  };
  return api;
}
export type Db = ReturnType<typeof openDb>;

// One connection for the whole server, kept through the reloads that happen while developing.
const kept = globalThis as unknown as { vyomDb?: Db };
export const db = () => (kept.vyomDb ??= openDb(process.env.VYOM_DB || join(/* turbopackIgnore: true */ process.cwd(), "data", "vyom.db")));
