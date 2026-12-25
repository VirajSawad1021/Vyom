import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sampleStore } from "../lib/sample.ts";
import { cloudKey, cloudMe, cloudSignIn, cloudSignUp } from "./cloud.ts";
import { standin } from "./standin.ts";

const CSV = "Item,Way,Total\nMomo,Table,100\nMomo,App,300\nTea,Table,50\nTea,App,50\n", word = () => crypto.randomUUID();
let s: Awaited<ReturnType<typeof standin>>;
before(async () => { s = await standin(); process.env.SUPABASE_URL = s.url; process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test"; });
after(() => s.close());
const client = () => createClient(s.url, "sb_publishable_test", { auth: { persistSession: false, autoRefreshToken: false } });
async function shop(name = "Tea House") { const c = client(), email = `${word()}@shop.test`, password = word(), mine = (await cloudSignUp(c, { email, password, shop: name }, "http://localhost/shop"))!; return { c, email, password, mine }; }
/** What a signed-in person could try by talking to the database without the app. */
const raw = async (c: SupabaseClient, sql: string) => { const { data } = await c.auth.getUser(); return s.pg.transaction(async (t) => { await t.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: data.user!.id })]); await t.exec("set local role authenticated"); return (await t.query(sql)).rows; }); };

test("cloud: Google signs someone in once, with no password, and they name their business", async () => {
  const jar = new Map<string, string>(), make = () => createClient(s.url, "x", { auth: { flowType: "pkce", autoRefreshToken: false, detectSessionInUrl: false, persistSession: true, storage: { getItem: (k) => jar.get(k) ?? null, setItem: (k, v) => void jar.set(k, v), removeItem: (k) => void jar.delete(k) } } });
  const c = make(), { data } = await c.auth.signInWithOAuth({ provider: "google", options: { redirectTo: "http://localhost:3400/api/google/back", skipBrowserRedirect: true } });
  const code = new URL((await fetch(data.url!, { redirect: "manual" })).headers.get("location")!).searchParams.get("code")!;
  // Somebody else's browser can't use the code.
  assert.ok((await createClient(s.url, "x", { auth: { flowType: "pkce", persistSession: false } }).auth.exchangeCodeForSession(code).catch((error) => ({ error }))).error);
  const again = new URL((await fetch(data.url!, { redirect: "manual" })).headers.get("location")!).searchParams.get("code")!;
  assert.equal((await c.auth.exchangeCodeForSession(again)).error, null);
  const mine = (await cloudMe(c))!, h = await mine.home();
  assert.deepEqual([h.user.shop, h.user.role, h.user.google], ["My shop", "owner", true]);
  await mine.nameShop("  Himal Kirana ");
  assert.equal((await mine.home()).user.shop, "Himal Kirana");
  await assert.rejects(mine.nameShop(" "), /name/);
  await mine.leave("");
  assert.equal(await cloudMe(c), null);
});
test("cloud: signs up, in and out", async () => {
  const { c, email, password, mine } = await shop();
  const u = (await mine.home()).user;
  assert.deepEqual([u.email, u.shop, u.role], [email, "Tea House", "owner"]);
  assert.ok(await cloudMe(c));
  assert.equal(await cloudMe(client()), null);
  await assert.rejects(cloudSignUp(client(), { email, password, shop: "Copy" }, ""), /already an account/);
  await assert.rejects(cloudSignIn(client(), email, word()), /don't match/);
  assert.equal((await (await cloudSignIn(client(), email, password)).home()).user.shop, "Tea House");
});
test("cloud: files stay with their own shop, even without the app in between", async () => {
  const a = await shop(), b = await shop("Other"), f = await a.mine.addFile({ name: " July \n sales ", csv: CSV });
  assert.deepEqual([f.name, f.rows, Math.abs(f.added - Date.now()) < 60_000], ["July sales", 4, true]);
  assert.equal((await a.mine.file(f.id)).csv, CSV);
  for (const go of [() => b.mine.file(f.id), () => b.mine.rename(f.id, "Mine"), () => b.mine.remove(f.id), () => b.mine.restore(f.id), () => b.mine.file("nonsense")]) await assert.rejects(go(), /not here|gone/);
  await a.mine.savePlan(sampleStore()); await a.mine.makeKey();
  for (const t of ["files", "plans", "ai_keys", "shops"]) assert.equal((await raw(b.c, `select * from public.${t} x where ${t === "shops" ? "id" : "owner"} <> auth.uid()`)).length, 0, t);
  const { data } = await a.c.auth.getUser();
  await assert.rejects(raw(b.c, `insert into public.files (owner, name, rows, csv) values ('${data.user!.id}', 'x', 1, 'x')`), /row-level security/);
  await assert.rejects(raw(b.c, "update public.shops set name = 'x'"), /permission denied/);
  await assert.rejects(s.pg.transaction(async (t) => { await t.exec("set local role anon"); await t.query("select * from public.files"); }), /permission denied/);
  await assert.rejects(a.mine.addFile({ name: "x", csv: "hello" }), /doesn't look like a table/);
});
test("cloud: a deleted file comes back for ten minutes, and fifty is the most", async () => {
  const { mine } = await shop(), f = await mine.addFile({ name: "a", csv: CSV });
  await mine.rename(f.id, "August"); await mine.remove(f.id);
  assert.deepEqual((await mine.home()).files, []);
  await mine.restore(f.id);
  assert.equal((await mine.home()).files[0].name, "August");
  await mine.remove(f.id);
  await s.pg.query("update public.files set removed = now() - interval '11 minutes' where id = $1", [f.id]);
  await assert.rejects(mine.restore(f.id), /gone for good/);
  await mine.home();
  assert.equal((await s.pg.query("select 1 from public.files where id = $1", [f.id])).rows.length, 0);
  for (let i = 0; i < 50; i++) await mine.addFile({ name: "f", csv: CSV });
  await assert.rejects(mine.addFile({ name: "f", csv: CSV }), /Delete one/);
});
test("cloud: a cash plan is kept whole, and a broken one is refused", async () => {
  const { mine } = await shop(), p = sampleStore();
  await mine.savePlan(p); await mine.savePlan({ ...p, cash: 5 });
  assert.deepEqual((await mine.home()).plan, { ...p, cash: 5 });
  await assert.rejects(mine.savePlan({ ...p, cash: -1 }), /could not be read/);
});
test("cloud: an AI key opens its own shop only, and a new one stops the old", async () => {
  const a = await shop(), f = await a.mine.addFile({ name: "July", csv: CSV }), b = await shop("Other"), other = await b.mine.addFile({ name: "Secret", csv: CSV }), old = await a.mine.makeKey(), key = await a.mine.makeKey();
  assert.equal(await cloudKey(old), null);
  assert.equal(await cloudKey("vyom_nope"), null);
  const got = (await cloudKey(key))!;
  assert.deepEqual([got.shop, got.files.map((x) => x.name), await got.csv(f.id), await got.csv(other.id)], ["Tea House", ["July"], CSV, ""]);
  assert.equal((await a.mine.home()).key, key.slice(-4));
  await a.mine.dropKey();
  assert.equal(await cloudKey(key), null);
});
test("cloud: deleting the account needs the password, and takes everything", async () => {
  const { c, mine, email, password } = await shop(), key = await mine.makeKey();
  await mine.addFile({ name: "f", csv: CSV });
  await assert.rejects(mine.leave(word()), /don't match/);
  // An open session that did not just type the password is not enough.
  const { data } = await c.auth.refreshSession();
  assert.match((await createClient(s.url, "x", { global: { headers: { Authorization: `Bearer ${data.session!.access_token}` } } }).rpc("leave")).error!.message, /sign in again/);
  await mine.leave(password);
  assert.equal(await cloudKey(key), null);
  await assert.rejects(cloudSignIn(client(), email, password), /don't match/);
});
test("cloud: with email checks on, a new shop is told to open the link; with no internet, it is told that", async () => {
  const strict = await standin(0, true), c = createClient(strict.url, "x", { auth: { persistSession: false } }), a = { email: "n@shop.test", password: word(), shop: "New" };
  assert.equal(await cloudSignUp(c, a, ""), null);
  await assert.rejects(cloudSignIn(c, a.email, a.password), /Open the link/);
  await strict.close();
  await assert.rejects(cloudSignIn(c, a.email, a.password), /internet connection/);
});
