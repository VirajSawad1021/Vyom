import { createHash, createHmac, randomUUID, scryptSync } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { PGlite } from "@electric-sql/pglite";

/**
 * A stand-in for Supabase, for tests only: a real Postgres in memory with the project's own migrations, and just
 * enough of the sign-in and database addresses for Vyom to talk to. `node src/server/standin.ts 3500` runs it by hand, and adding `confirm` turns on the email check.
 */
export async function standin(port = 0, confirm = false) {
  const pg = new PGlite(), SECRET = randomUUID(), people = new Map<string, { id: string; pass: string; ok: boolean; google?: boolean }>(), codes = new Map<string, { email: string; challenge: string }>(), refresh = new Map<string, string>();
  await pg.exec(`create role anon; create role authenticated; create schema auth; grant usage on schema auth to anon, authenticated;
    create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb);
    create function auth.jwt() returns jsonb language sql stable as $$ select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb $$;
    create function auth.uid() returns uuid language sql stable as $$ select nullif(auth.jwt() ->> 'sub', '')::uuid $$;`);
  const dir = new URL("../../supabase/migrations/", import.meta.url);
  for (const f of readdirSync(dir).sort()) await pg.exec(readFileSync(new URL(f, dir), "utf8"));

  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url"), sign = (s: string) => createHmac("sha256", SECRET).update(s).digest("base64url"), scramble = (p: string) => scryptSync(p, SECRET, 16).toString("hex");
  const session = (email: string, typed: number) => {
    const at = Math.floor(Date.now() / 1000), sub = people.get(email)!.id, body = `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, email, role: "authenticated", iat: at, exp: at + 3600, app_metadata: { providers: [people.get(email)!.google ? "google" : "email"] }, amr: [{ method: people.get(email)!.google ? "oauth" : "password", timestamp: typed }] })}`, again = randomUUID();
    refresh.set(again, email);
    return { access_token: `${body}.${sign(body)}`, token_type: "bearer", expires_in: 3600, expires_at: at + 3600, refresh_token: again, user: { id: sub, email, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [], created_at: new Date().toISOString() } };
  };
  const who = (auth?: string) => { const [h, p, s] = (auth ?? "").replace(/^Bearer /, "").split("."); if (!s || sign(`${h}.${p}`) !== s) return null; const c = JSON.parse(Buffer.from(p, "base64url").toString()); return c.exp > Date.now() / 1000 ? c : null; };
  const no = (status: number, code: string) => ({ status, body: { code, error_code: code, msg: code, message: code } });
  async function answer(method: string, url: URL, auth: string | undefined, b: Record<string, string>): Promise<{ status: number; body: unknown; to?: string }> {
    const alive = new Set<string>();
    // Someone may have been deleted by the database itself.
    for (const { id } of (await pg.query<{ id: string }>("select id from auth.users")).rows) alive.add(id);
    for (const [email, p] of people) if (!alive.has(p.id)) people.delete(email);
    const path = url.pathname, now = Math.floor(Date.now() / 1000), claims = who(auth);
    if (path === "/auth/v1/signup") {
      const { email, password, data } = b as unknown as { email: string; password: string; data: unknown };
      if (people.has(email)) return no(422, "user_already_exists");
      const id = randomUUID();
      people.set(email, { id, pass: scramble(password), ok: !confirm });
      await pg.query("insert into auth.users values ($1, $2, $3)", [id, email, JSON.stringify(data)]);
      return { status: 200, body: confirm ? { id, email, identities: [] } : session(email, now) };
    }
    if (path === "/auth/v1/settings") return { status: 200, body: { external: { google: true } } };
    // Google itself, played by one made-up person who always says yes.
    if (path === "/auth/v1/authorize") { const code = randomUUID(); codes.set(code, { email: "g@shop.test", challenge: url.searchParams.get("code_challenge") ?? "" }); return { status: 302, body: null, to: `${url.searchParams.get("redirect_to")}?code=${code}` }; }
    if (path === "/auth/v1/token" && url.searchParams.get("grant_type") === "pkce") {
      const c = codes.get(b.auth_code); codes.delete(b.auth_code);
      if (!c || createHash("sha256").update(b.code_verifier ?? "").digest("base64url") !== c.challenge) return no(400, "bad_code_verifier");
      if (!people.has(c.email)) { const id = randomUUID(); people.set(c.email, { id, pass: "", ok: true, google: true }); await pg.query("insert into auth.users values ($1, $2, $3)", [id, c.email, JSON.stringify({ full_name: "Made Up" })]); }
      return { status: 200, body: session(c.email, now) };
    }
    if (path === "/auth/v1/token") {
      if (url.searchParams.get("grant_type") === "refresh_token") { const email = refresh.get(b.refresh_token); return email && people.has(email) ? { status: 200, body: session(email, 0) } : no(400, "refresh_token_not_found"); }
      const p = people.get(b.email);
      return !p || p.pass !== scramble(b.password) ? no(400, "invalid_credentials") : p.ok ? { status: 200, body: session(b.email, now) } : no(400, "email_not_confirmed");
    }
    if (path === "/auth/v1/user") return claims && people.has(claims.email) ? { status: 200, body: session(claims.email, 0).user } : no(403, "user_not_found");
    if (path === "/auth/v1/logout") return { status: 204, body: null };
    if (path === "/auth/v1/.well-known/jwks.json") return { status: 200, body: { keys: [] } };
    const fn = path.match(/^\/rest\/v1\/rpc\/(\w+)$/)?.[1];
    if (!fn || method !== "POST") return no(404, "PGRST202");
    try {
      const names = Object.keys(b).map((k) => k.replace(/\W/g, "")), values = Object.values(b as Record<string, unknown>).map((v) => (v && typeof v === "object" ? JSON.stringify(v) : v));
      const got = await pg.transaction(async (t) => {
        await t.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify(claims ?? {})]);
        await t.exec(`set local role ${claims ? "authenticated" : "anon"}`);
        return t.query<{ got: unknown }>(`select public.${fn}(${names.map((n, i) => `"${n}" => $${i + 1}`).join(", ")}) as got`, values);
      });
      if (fn === "leave") people.delete(claims.email);
      return { status: 200, body: got.rows[0]?.got ?? null };
    } catch (e) { const x = e as { code?: string; message: string }; return { status: Number(x.code?.match(/^PT(\d{3})$/)?.[1] ?? 400), body: { code: x.code, message: x.message, details: null, hint: null } }; }
  }
  const server = createServer(async (q, r) => {
    let text = "";
    for await (const c of q) text += c;
    const { status, body, to } = await answer(q.method!, new URL(q.url!, "http://x"), q.headers.authorization, text ? JSON.parse(text) : {});
    r.writeHead(status, { "content-type": "application/json", ...(to ? { location: to } : {}) }).end(status === 204 ? undefined : JSON.stringify(body));
  });
  await new Promise<void>((ok) => server.listen(port, "127.0.0.1", ok));
  const { port: at } = server.address() as { port: number };
  return { url: `http://127.0.0.1:${at}`, pg, close: async () => { server.closeAllConnections(); server.close(); await pg.close(); } };
}
if (process.argv[1]?.endsWith("standin.ts")) console.log((await standin(Number(process.argv[2] ?? 3500), process.argv[3] === "confirm")).url);
