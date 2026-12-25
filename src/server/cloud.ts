import { createHash, randomBytes } from "node:crypto";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { readTable } from "../lib/data.ts";
import { clean, MAX_FILE, Refusal, type FileInfo, type Home } from "./db.ts";
import { planShape } from "./plan.ts";
import type { ByKey, Mine } from "./vault.ts";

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
const safe = (p: unknown) => { const ok = planShape.safeParse(p); return ok.success ? ok.data : null; };

export async function cloudMe(c: SupabaseClient): Promise<Mine | null> {
  const { data } = await c.auth.getClaims();
  return data?.claims.sub ? cloudMine(c, String(data.claims.email ?? "")) : null;
}
export function cloudMine(c: SupabaseClient, email: string): Mine {
  const must = async (done: Promise<boolean>, or = GONE) => { if (!(await done)) throw new Refusal(or, 404); };
  const mine: Mine = {
    async home(): Promise<Home> {
      const h = await rpc<{ shop: string; files: FileInfo[]; plan: unknown; key: string | null } | null>(c, "home");
      if (!h) throw new Refusal("Sign in first.", 401);
      return { user: { email, shop: h.shop }, files: h.files, plan: h.plan ? safe(h.plan) : null, key: h.key };
    },
    async addFile(a) {
      const name = clean(a.name, 80) || "Sales", csv = typeof a.csv === "string" ? a.csv.replaceAll("\u0000", "") : "";
      if (csv.length > MAX_FILE) throw new Refusal("This file is over 10 MB. Export a shorter period and try again.", 413);
      let rows: number;
      try { rows = readTable(csv, name).rows.length; } catch (e) { throw new Refusal((e as Error).message); }
      return rpc<FileInfo>(c, "add_file", { name, rows, csv });
    },
    async file(id) { const f = await rpc<(FileInfo & { csv: string }) | null>(c, "read_file", { file: uuid(id) }); if (!f) throw new Refusal(GONE, 404); return f; },
    async rename(id, to) { const name = clean(to, 80); if (!name) throw new Refusal("Give the file a name."); await must(rpc(c, "rename_file", { file: uuid(id), name })); },
    remove: (id) => must(rpc(c, "remove_file", { file: uuid(id) })),
    restore: (id) => must(rpc(c, "restore_file", { file: uuid(id) }), "That file is gone for good."),
    async savePlan(p) { const ok = planShape.safeParse(p); if (!ok.success) throw new Refusal("That cash plan could not be read."); await rpc(c, "save_plan", { plan: ok.data }); },
    async makeKey() { const key = `vyom_${randomBytes(32).toString("base64url")}`; await rpc(c, "set_key", { hash: createHash("sha256").update(key).digest("hex"), ending: key.slice(-4) }); return key; },
    dropKey: () => rpc(c, "drop_key"),
    async leave(password) {
      const fresh = brief(), { error } = await fresh.auth.signInWithPassword({ email, password: typeof password === "string" ? password : "" });
      if (error) stop(typeof password === "string" && password ? error : { code: "invalid_credentials", message: "" });
      await rpc(fresh, "leave");
      await c.auth.signOut({ scope: "local" }).catch(() => {});
    },
  };
  return mine;
}

/** Null when the account is made but the link in the email still has to be opened. */
export async function cloudSignUp(c: SupabaseClient, a: { email: string; password: string; shop: string }, back: string): Promise<Mine | null> {
  const { data, error } = await c.auth.signUp({ email: a.email, password: a.password, options: { data: { shop: a.shop }, emailRedirectTo: back } });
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
  const c = brief(), s = await rpc<{ shop: string; files: FileInfo[]; plan: unknown } | null>(c, "shop_by_key", { key });
  return s && { shop: s.shop, files: s.files, plan: s.plan ? safe(s.plan) : null, csv: async (file) => (await rpc<string | null>(c, "file_by_key", { key, file })) ?? "" };
}
