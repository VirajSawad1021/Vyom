import { createServerClient } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { cloudKey, cloudMe, cloudOn, cloudSignIn, cloudSignUp, settings } from "./cloud";
import { checkNew, db, MAX_FILE, Refusal, SESSION_DAYS } from "./db";
import { localKey, localMine, type ByKey, type Mine } from "./vault";

const NAME = "vyom_session";
/** Scripts on the page never see the session, and it only travels over HTTPS wherever there is HTTPS. */
export const cookie = (secure: boolean) => ({ httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: SESSION_DAYS * 86_400 });
const secure = async () => { const h = await headers(); return (h.get("x-forwarded-proto") ?? h.get("origin") ?? "http").startsWith("https"); };
async function client() {
  const jar = await cookies();
  return createServerClient(...settings(), { cookieOptions: { name: "vyom_cloud", ...cookie(await secure()) }, cookies: {
    getAll: () => jar.getAll(),
    // A page can't write cookies. The proxy has already refreshed them by then.
    setAll: (all) => { try { for (const { name, value, options } of all) jar.set(name, value, options); } catch {} },
  } });
}
const enter = async (t: string) => { (await cookies()).set(NAME, t, cookie(await secure())); return localMine(db().who(t)!); };

/** Whoever is signed in, or null. */
export async function me(): Promise<Mine | null> {
  if (cloudOn()) return cloudMe(await client());
  const t = (await cookies()).get(NAME)?.value, u = t ? db().who(t) : null;
  return u && localMine(u);
}
export async function signUp(request: Request, a: Record<string, unknown>) {
  if (!cloudOn()) return (await enter(await db().signUp(a))).home();
  const joins = a.join !== undefined, ok = checkNew(joins ? { ...a, shop: "-" } : a), got = await cloudSignUp(await client(), joins ? { ...ok, join: a.join } : ok, new URL("/shop", request.headers.get("origin") ?? request.url).href);
  return got ? got.home() : { confirm: ok.email };
}
export async function signIn(a: Record<string, unknown>) {
  if (!cloudOn()) return (await enter(await db().signIn(a))).home();
  return (await cloudSignIn(await client(), String(a.email ?? "").trim().toLowerCase().slice(0, 200), String(a.password ?? "").slice(0, 200))).home();
}
const send = (to: string) => new Response(null, { status: 303, headers: { location: to, "cache-control": "no-store" } });
export async function googleStart(request: Request): Promise<Response> {
  if (!cloudOn()) return send("/shop?google=off");
  const h = request.headers, at = new URL(request.url), here = `${h.get("x-forwarded-proto") ?? at.protocol.replace(":", "")}://${h.get("x-forwarded-host") ?? h.get("host") ?? at.host}`;
  const { data, error } = await (await client()).auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${here}/api/google/back`, skipBrowserRedirect: true, queryParams: { prompt: "select_account" } } });
  return send(error || !data.url ? "/shop?google=failed" : data.url);
}
/** The other half of the code is in a cookie from googleStart, so a link made by someone else signs nobody in. */
export async function googleBack(request: Request): Promise<Response> {
  const code = new URL(request.url).searchParams.get("code");
  if (!cloudOn() || !code) return send("/shop?google=failed");
  const { error } = await (await client()).auth.exchangeCodeForSession(code);
  if (error) console.error(`Google sign-in: ${error.message}`);
  return send(error ? "/shop?google=failed" : "/shop?google=in");
}
export async function signOut() {
  if (cloudOn()) { await (await client()).auth.signOut({ scope: "local" }); return; }
  const jar = await cookies(), t = jar.get(NAME)?.value;
  if (t) db().signOut(t);
  jar.delete(NAME);
}
export const byKey = async (key: string): Promise<ByKey | null> => (cloudOn() ? cloudKey(key) : localKey(key));

export async function body(request: Request): Promise<Record<string, unknown>> {
  if (Number(request.headers.get("content-length") ?? 0) > MAX_FILE * 4) throw new Refusal("This file is over 10 MB. Export a shorter period and try again.", 413);
  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object") throw new Refusal("That request could not be read.");
  return b;
}
type Work = (request: Request, id: string) => Promise<unknown>;
const NONE = { "cache-control": "no-store" };
/** Answers with JSON. A change is refused when another website sent it, whatever cookies came with it. */
export const open = (work: Work) => async (request: Request, at?: { params: Promise<{ id?: string }> }) => {
  try {
    const from = request.headers.get("origin");
    if (request.method !== "GET" && (request.headers.get("sec-fetch-site") === "cross-site" || (from && URL.parse(from)?.host !== (request.headers.get("x-forwarded-host") ?? request.headers.get("host"))))) throw new Refusal("That came from another site.", 403);
    const got = await work(request, (await at?.params)?.id ?? "");
    return got instanceof Response ? got : Response.json(got ?? {}, { headers: NONE });
  } catch (e) {
    if (e instanceof Refusal) return Response.json({ error: e.message }, { status: e.status, headers: NONE });
    console.error(e);
    return Response.json({ error: "Something went wrong on our side. Try again." }, { status: 500, headers: NONE });
  }
};
/** The same, for someone who is signed in. */
export const signedIn = (work: (mine: Mine, request: Request, id: string) => Promise<unknown>) => open(async (request, id) => { const m = await me(); if (!m) throw new Refusal("Sign in first.", 401); return work(m, request, id); });
