import assert from "node:assert/strict";
import test from "node:test";
import { sampleStore } from "../lib/sample.ts";
import { MAX_FILES, openDb } from "./db.ts";

const CSV = "Item,Way,Total\nMomo,Table,100\nMomo,App,300\nTea,Table,50\nTea,App,50\n", word = () => crypto.randomUUID();
async function shop(d = openDb(":memory:"), email = "a@shop.test") { const password = word(), token = await d.signUp({ email, password, shop: "Tea House" }); return { d, email, password, token, u: d.who(token)! }; }

test("signs up, in and out", async () => {
  const { d, email, password, token, u } = await shop();
  assert.equal(u.shop, "Tea House");
  await assert.rejects(d.signUp({ email: email.toUpperCase(), password, shop: "Copy" }), /already an account/);
  await assert.rejects(d.signUp({ email: "b@shop.test", password: "short", shop: "B" }), /at least 8/);
  await assert.rejects(d.signUp({ email: "nope", password, shop: "B" }), /email address/);
  const second = await d.signIn({ email: ` ${email.toUpperCase()} `, password });
  assert.equal(d.who(second)!.id, u.id);
  d.signOut(token);
  assert.equal(d.who(token), null);
  assert.ok(d.who(second));
  assert.equal(d.who("made-up"), null);
});
test("stops guessing after eight wrong passwords, then lets the owner back in", async () => {
  let at = 1e12;
  const { d, email, password } = await shop(openDb(":memory:", () => at));
  for (let i = 0; i < 8; i++) await assert.rejects(d.signIn({ email, password: word() }), /don't match/);
  await assert.rejects(d.signIn({ email, password }), /Too many/);
  at += 16 * 60_000;
  assert.ok(await d.signIn({ email, password }));
});
test("a session ends after thirty days", async () => {
  let at = 1e12;
  const { d, token } = await shop(openDb(":memory:", () => at));
  at += 31 * 864e5;
  assert.equal(d.who(token), null);
});
test("keeps files to their own account, and brings one back only for ten minutes", async () => {
  let at = 1e12;
  const a = await shop(openDb(":memory:", () => at)), b = await shop(a.d, "b@shop.test"), d = a.d;
  const f = d.addFile(a.u.id, { name: " July \n sales ", csv: CSV });
  assert.deepEqual([f.name, f.rows], ["July sales", 4]);
  assert.equal(d.file(a.u.id, f.id).csv, CSV);
  for (const go of [() => d.file(b.u.id, f.id), () => d.rename(b.u.id, f.id, "Mine"), () => d.remove(b.u.id, f.id), () => d.restore(b.u.id, f.id)]) assert.throws(go, /not here|gone/);
  assert.throws(() => d.addFile(a.u.id, { name: "x", csv: "hello" }), /doesn't look like a table/);
  d.rename(a.u.id, f.id, "August");
  d.remove(a.u.id, f.id);
  assert.deepEqual(d.files(a.u.id), []);
  d.restore(a.u.id, f.id);
  assert.equal(d.files(a.u.id)[0].name, "August");
  d.remove(a.u.id, f.id);
  at += 11 * 60_000;
  assert.throws(() => d.restore(a.u.id, f.id), /gone for good/);
  for (let i = 0; i < MAX_FILES; i++) d.addFile(a.u.id, { name: "f", csv: CSV });
  assert.throws(() => d.addFile(a.u.id, { name: "f", csv: CSV }), /Delete one/);
});
test("saves a cash plan and refuses a broken one", async () => {
  const { d, u } = await shop(), s = sampleStore();
  d.savePlan(u.id, s);
  assert.deepEqual(d.plan(u.id), s);
  for (const bad of [null, {}, { ...s, cash: -1 }, { ...s, today: "soon" }, { ...s, products: [{ ...s.products[0], pack: 0 }] }]) assert.throws(() => d.savePlan(u.id, bad), /could not be read/);
});
test("a new AI key stops the old one, and only the key's own shop answers", async () => {
  const { d, u } = await shop(), old = d.makeKey(u.id), key = d.makeKey(u.id);
  assert.equal(d.whoseKey(old), null);
  assert.equal(d.whoseKey(key)!.id, u.id);
  assert.equal(d.home(u).key, key.slice(-4));
  d.dropKey(u.id);
  assert.equal(d.whoseKey(key), null);
});
test("deleting the account takes everything, and needs the password", async () => {
  const { d, u, token, email, password } = await shop(), key = d.makeKey(u.id), f = d.addFile(u.id, { name: "f", csv: CSV });
  await assert.rejects(d.leave(u, word()), /don't match/);
  await d.leave(u, password);
  assert.equal(d.who(token), null);
  assert.equal(d.whoseKey(key), null);
  assert.throws(() => d.file(u.id, f.id), /not here/);
  await assert.rejects(d.signIn({ email, password }), /don't match/);
});
