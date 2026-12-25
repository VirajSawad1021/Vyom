import { createHash, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readTable } from "../lib/data.ts";
import { clean, MAX_FILE, Refusal, type FileInfo, type Home } from "./db.ts";
import { enough, Not, PAGE, RECORDS, salesCsv, type Book, type Counts, type Entry, type Event, type Person, type Role, type Sale } from "../lib/records.ts";
import { codeOf, newCode, NO_CODE } from "./book.ts";
import { planShape } from "./plan.ts";
import { recordsFile, type ByKey, type Mine } from "./vault.ts";

/** Everything Vyom keeps, in Supabase. Used when SUPABASE_URL is set. The rules that keep shops apart live in the database: see supabase/migrations. */
export const cloudOn = () => !!process.env.SUPABASE_URL && !!process.env.SUPABASE_PUBLISHABLE_KEY;
export const settings = () => [process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!] as const;
const AWAY = "Vyom can't reach its online database. Check the internet connection and try again.", GONE = "That file is not here any more.";
/** A client that forgets who it is as soon as the request is over. */
const brief = () => createClient(...settings(), { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } });

const WORDS: Record<string, [string, number]> = {
  invalid_credentials: ["That email and password don't match.", 401],
  email_not_confirmed: ["Open the link in the email we sent you first, then sign in.", 401],
  user_already_exists: ["There is already an account with this email. Sign in instead.", 409],
  email_exists: ["There is already an account with this email. Sign in instead.", 409],
  weak_password: ["That password is too easy to guess. Try a longer one.", 400],
  email_address_invalid: ["That email address can't be used. Try another one.", 400],
  email_address_not_authorized: ["Vyom can't send its sign-up email to that address yet.", 400],
  over_email_send_rate_limit: ["Too many sign-up emails went out in the last hour. Try again later.", 429],
  over_request_rate_limit: ["Too many tries. Wait a few minutes and try again.", 429],
  signup_disabled: ["New accounts can't be made right now.", 403],
};
type Trouble = { code?: string; status?: number; message: string; name?: string };
function stop(e: Trouble): never {
  const w = e.code && WORDS[e.code];
  if (w) throw new Refusal(...w);
  // The database's own refusals carry their status in the code: PT400, PT403.
  if (e.code?.startsWith("PT")) throw new Refusal(e.message, Number(e.code.slice(2)));
  if (e.name === "AuthRetryableFetchError" || /fetch failed|network/i.test(e.message)) throw new Refusal(AWAY, 503);
  if (e.status === 429) throw new Refusal(...WORDS.over_request_rate_limit);
  throw new Error(`Supabase: ${e.code ?? e.status ?? ""} ${e.message}`);
}
async function rpc<T>(c: SupabaseClient, name: string, args: Record<string, unknown> = {}): Promise<T> {
  const { data, error } = await c.rpc(name, args);
  if (error) stop(error);
  return data as T;
}
const uuid = (id: string) => { if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Refusal(GONE, 404); return id; };
/** A plan is checked on the way out too, since the database only knows that it is JSON. */
type Info = { n: number; items: number; ways: number; at: number } | null;
const bookFile = (b: Info) => recordsFile(b && enough(b.n, b.items, b.ways) ? { rows: b.n, added: b.at } : null);
const withBook = (files: FileInfo[], b: Info) => [...files, ...bookFile(b)].sort((x, y) => y.added - x.added);
const safe = (p: unknown) => { const ok = planShape.safeParse(p); return ok.success ? ok.data : null; };

export async function cloudMe(c: SupabaseClient): Promise<Mine | null> {
  const { data } = await c.auth.getClaims();
  const ways = (data?.claims.app_metadata as { providers?: string[] } | undefined)?.providers ?? [];
  return data?.claims.sub ? cloudMine(c, String(data.claims.email ?? ""), ways.includes("google") && !ways.includes("email")) : null;
}
let google = { on: false, until: 0 };
/** Whether Google is switched on in the Supabase project. Asked at most once a minute. */
export async function googleOn(): Promise<boolean> {
  if (google.until > Date.now()) return google.on;
  const [url, key] = settings(), r = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key }, cache: "no-store", signal: AbortSignal.timeout(5000) }).then((x) => x.json()).catch(() => null) as { external?: { google?: boolean } } | null;
  google = { on: !!r?.external?.google, until: Date.now() + (r ? 60_000 : 5000) };
  return google.on;
}
export function cloudMine(c: SupabaseClient, email: string, google = false): Mine {
  const must = async (done: Promise<boolean>, or = GONE) => { if (!(await done)) throw new Refusal(or, 404); };
  type Raw = { id: string; role: Role; name: string; shop: string; book: Info; files: FileInfo[]; plan: unknown; key: string | null };
  const whole = async () => { const h = await rpc<Raw | null>(c, "home"); if (!h) throw new Refusal("Sign in first.", 401); return h; };
  const OWNER = "Only the owner can do that.", owns = async () => { if ((await whole()).role !== "owner") throw new Refusal(OWNER, 403); };
  const mine: Mine = {
    async home(): Promise<Home> {
      const h = await whole();
      return { user: { id: h.id, email, shop: h.shop, role: h.role, name: h.name, ...(google ? { google } : {}) }, files: withBook(h.files, h.book), plan: h.plan ? safe(h.plan) : null, key: h.key };
    },
    async addFile(a) {
      const name = clean(a.name, 80) || "Sales", csv = typeof a.csv === "string" ? a.csv.replaceAll("\u0000", "") : "";
      if (csv.length > MAX_FILE) throw new Refusal("This file is over 10 MB. Export a shorter period and try again.", 413);
      let rows: number;
      try { rows = readTable(csv, name).rows.length; } catch (e) { throw new Refusal((e as Error).message); }
      await owns();
      return rpc<FileInfo>(c, "add_file", { name, rows, csv });
    },
    async file(id) {
      if (id === RECORDS) { const h = await whole(), f = bookFile(h.book)[0]; if (h.role === "staff") throw new Refusal(OWNER, 403); if (!f) throw new Refusal("There are not enough approved sales yet.", 404); return { ...f, csv: salesCsv(await rpc<Sale[]>(c, "book_sales")) }; }
      const f = await rpc<(FileInfo & { csv: string }) | null>(c, "read_file", { file: uuid(id) }); if (!f) throw new Refusal(GONE, 404); return f;
    },
    async rename(id, to) { const name = clean(to, 80); if (!name) throw new Refusal("Give the file a name."); await must(rpc(c, "rename_file", { file: uuid(id), name })); },
    remove: (id) => must(rpc(c, "remove_file", { file: uuid(id) })),
    restore: (id) => must(rpc(c, "restore_file", { file: uuid(id) }), "That file is gone for good."),
    async savePlan(p) { const ok = planShape.safeParse(p); if (!ok.success) throw new Refusal("That cash plan could not be read."); await owns(); await rpc(c, "save_plan", { plan: ok.data }); },
    async makeKey() { await owns(); const key = `vyom_${randomBytes(32).toString("base64url")}`; await rpc(c, "set_key", { hash: createHash("sha256").update(key).digest("hex"), ending: key.slice(-4) }); return key; },
    dropKey: () => rpc(c, "drop_key"),
    async nameShop(to) { const name = clean(to, 60); if (!name) throw new Refusal("Give your business a name."); if (!(await rpc<boolean>(c, "rename_shop", { name }))) throw new Refusal(OWNER, 403); },
    async leave(password) {
      // No password to type: the database asks for a recent Google sign-in instead.
      if (google) { await rpc(c, "leave"); await c.auth.signOut({ scope: "local" }).catch(() => {}); return; }
      const fresh = brief(), { error } = await fresh.auth.signInWithPassword({ email, password: typeof password === "string" ? password : "" });
      if (error) stop(typeof password === "string" && password ? error : { code: "invalid_credentials", message: "" });
      await rpc(fresh, "leave");
      await c.auth.signOut({ scope: "local" }).catch(() => {});
    },
    async book(a) { const b = await rpc<{ entries: Entry[]; counts: Counts }>(c, "book_list", { state: a.state ?? null, before: a.before ?? null, page: PAGE }); return { entries: b.entries.slice(0, PAGE), counts: b.counts, more: b.entries.length > PAGE } satisfies Book; },
    add: (sales, photo) => rpc<Entry[]>(c, "book_add", { sales, photo: photo ?? null }),
    billSeen: (photo) => rpc<number | null>(c, "bill_seen", { mark: createHash("sha256").update(photo).digest("hex") }),
    billPhoto: (id) => rpc<string>(c, "bill_photo", { bill: uuid(id) }),
    act: (a) => rpc<Entry[]>(c, "book_act", { entries: a.on, what: a.what, sale: a.sale, why: a.why }),
    async history(a) { const l = await rpc<Event[]>(c, "book_history", { entry: a.entry ? uuid(a.entry) : null, before: a.before ?? null, page: PAGE }); return { events: l.slice(0, PAGE), more: l.length > PAGE }; },
    people: () => rpc<Person[]>(c, "team_list"),
    async askIn(name, role) { const code = newCode(); await rpc(c, "team_ask", { code: createHash("sha256").update(codeOf(code)).digest("hex"), name, role }); return code; },
    async dropPerson(id) { if (!(await rpc<boolean>(c, "team_drop", { person: uuid(id) }))) throw new Refusal("That person is not on your team.", 404); },
  };
  return mine;
}

/** Null when the account is made but the link in the email still has to be opened. */
export async function cloudSignUp(c: SupabaseClient, a: { email: string; password: string; shop: string; join?: unknown }, back: string): Promise<Mine | null> {
  const join = a.join === undefined ? null : codeOf(a.join);
  if (join !== null && !(await rpc<boolean>(brief(), "invite_ok", { code: join }))) throw new Not(NO_CODE);
  const { data, error } = await c.auth.signUp({ email: a.email, password: a.password, options: { data: join === null ? { shop: a.shop } : { join }, emailRedirectTo: back } });
  if (error) stop(error);
  return data.session ? cloudMine(c, a.email) : null;
}
export async function cloudSignIn(c: SupabaseClient, email: string, password: string): Promise<Mine> {
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) stop(error);
  return cloudMine(c, email);
}
export async function cloudKey(key: string): Promise<ByKey | null> {
  if (!/^vyom_[\w-]{43}$/.test(key)) return null;
  const c = brief(), s = await rpc<{ shop: string; book: Info; files: FileInfo[]; plan: unknown } | null>(c, "shop_by_key", { key });
  return s && { shop: s.shop, files: withBook(s.files, s.book), plan: s.plan ? safe(s.plan) : null, csv: async (file) => (file === RECORDS ? salesCsv((await rpc<Sale[] | null>(c, "sales_by_key", { key })) ?? []) : await rpc<string | null>(c, "file_by_key", { key, file })) ?? "" };
}
