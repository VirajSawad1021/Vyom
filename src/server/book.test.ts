import assert from "node:assert/strict";
import test, { after, before } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { actOf, salesOf, type Sale, type What } from "../lib/records.ts";
import { cloudKey, cloudSignIn, cloudSignUp } from "./cloud.ts";
import { openDb } from "./db.ts";
import { standin } from "./standin.ts";
import { localKey, localMine, type ByKey, type Mine } from "./vault.ts";

// The same tests run against both places a business's records can be kept, since the rules are written twice.
type Place = { up: (a: { shop?: string; join?: string }) => Promise<{ mine: Mine; id: string; password: string; again: () => Promise<Mine | null> }>; key: (k: string) => Promise<ByKey | null>; sql: (q: string) => Promise<unknown> };
const word = () => crypto.randomUUID(), TODAY = "2027-01-20", sale = (x: Partial<Sale> = {}): Sale => ({ day: "2027-01-05", item: "Momo", way: "Table", units: 2, each: 150, ...x });
const held = globalThis as unknown as { vyomDb?: ReturnType<typeof openDb> };
let s: Awaited<ReturnType<typeof standin>>;
before(async () => { held.vyomDb = openDb(":memory:"); s = await standin(); process.env.SUPABASE_URL = s.url; process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test"; });
after(() => s.close());
const local: Place = {
  async up(a) { const d = held.vyomDb!, email = `${word()}@shop.test`, password = word(), u = d.who(await d.signUp({ email, password, ...a }))!; return { mine: localMine(u), id: u.id, password, again: async () => d.signIn({ email, password }).then((t) => localMine(d.who(t)!), () => null) }; },
  key: async (k) => localKey(k), sql: async (q) => held.vyomDb!.raw(q),
};
const cloud: Place = {
  async up(a) { const c = createClient(s.url, "x", { auth: { persistSession: false, autoRefreshToken: false } }), email = `${word()}@shop.test`, password = word(), mine = (await cloudSignUp(c, { email, password, shop: a.shop ?? "-", ...(a.join === undefined ? {} : { join: a.join }) }, ""))!; return { mine, id: (await mine.home()).user.id, password, again: async () => cloudSignIn(createClient(s.url, "x", { auth: { persistSession: false } }), email, password).catch(() => null) }; },
  key: cloudKey, sql: (q) => s.pg.exec(q.replace(/ (history|bills)/, " public.$1")),
};
const act = (m: Mine, e: { id: string; step: number } | { id: string; step: number }[], what: What, more: { sale?: Sale; why?: string } = {}) => m.act(actOf({ on: [e].flat(), what, ...more }, TODAY));
async function team(p: Place) {
  const owner = await p.up({ shop: "Tea House" }), join = async (name: string, role: "manager" | "staff") => p.up({ join: ` ${(await owner.mine.askIn(name, role)).toLowerCase()} ` });
  return { owner, mina: await join("Mina", "manager"), sita: await join("Sita", "staff"), hari: await join("Hari", "staff") };
}

for (const [where, p] of [["here", local], ["cloud", cloud]] as const) {
  test(`${where}: a code lets one person in, once`, async () => {
    const { owner, sita } = await team(p), u = (await sita.mine.home()).user;
    assert.deepEqual([u.shop, u.role, u.name], ["Tea House", "staff", "Sita"]);
    assert.deepEqual((await owner.mine.people()).map((x) => [x.name, x.role]), [["Mina", "manager"], ["Sita", "staff"], ["Hari", "staff"]]);
    const code = await owner.mine.askIn("Gita", "staff");
    await p.up({ join: code });
    await assert.rejects(p.up({ join: code }), /code doesn't work/);
    await assert.rejects(p.up({ join: "NOPE" }), /code doesn't work/);
  });
  test(`${where}: nothing staff add counts until it is approved`, async () => {
    const { owner, mina, sita, hari } = await team(p), [a, b] = await sita.mine.add([sale(), sale({ item: "Tea", units: 1.5, each: 40 })]);
    assert.deepEqual([a.no, b.no, a.state, a.name], [1, 2, "waiting", "Sita"]);
    await assert.rejects(act(sita.mine, a, "approve"), /Only the owner or a manager/);
    assert.equal((await hari.mine.book({})).entries.length, 0);
    await assert.rejects(act(hari.mine, a, "remove"), /not here/);
    const [back] = await act(mina.mine, a, "back", { why: "Price is 180" });
    assert.equal(back.state, "back");
    const [fixed] = await act(sita.mine, back, "edit", { sale: sale({ each: 180 }) });
    assert.equal(fixed.state, "waiting");
    const done = await act(mina.mine, [fixed, b], "approve");
    assert.deepEqual(done.map((e) => e.state), ["approved", "approved"]);
    assert.deepEqual((await owner.mine.book({ state: "todo" })).counts, { waiting: 0, back: 0, approved: 2, removed: 0, todo: 0 });
    const h = await owner.mine.history({ entry: a.id });
    assert.deepEqual(h.events.map((e) => [e.name, e.what, e.why, e.before?.sale.each, e.after.sale.each]), [["Mina", "approve", "", 180, 180], ["Sita", "edit", "", 150, 180], ["Mina", "back", "Price is 180", 150, 150], ["Sita", "add", "", undefined, 150]]);
  });
  test(`${where}: a manager can't approve their own, and an approved sale changes only with a reason`, async () => {
    const { owner, mina, sita } = await team(p), [e] = await mina.mine.add([sale()]);
    await assert.rejects(act(mina.mine, e, "approve"), /Someone else/);
    const [ok] = await act(owner.mine, e, "approve");
    await assert.rejects(act(mina.mine, ok, "edit", { sale: sale({ units: 9 }) }), /already decided/);
    await assert.rejects(act(mina.mine, ok, "correct", { sale: sale({ units: 9 }) }), /what was wrong/);
    const [asked] = await act(mina.mine, ok, "correct", { sale: sale({ units: 9 }), why: "Counted wrong" });
    assert.deepEqual([asked.state, asked.sale.units, asked.wish?.sale?.units, asked.wish?.name], ["approved", 2, 9, "Mina"]);
    await assert.rejects(act(mina.mine, asked, "approve"), /Someone else/);
    await assert.rejects(act(owner.mine, asked, "remove", { why: "x" }), /already waiting/);
    assert.equal((await owner.mine.book({ state: "todo" })).counts.todo, 1);
    const [now] = await act(owner.mine, asked, "approve");
    assert.deepEqual([now.state, now.sale.units, now.wish], ["approved", 9, null]);
    const [mine] = await sita.mine.add([sale()]), [yes] = await act(mina.mine, mine, "approve"), [gone] = await act(sita.mine, yes, "remove", { why: "Added twice" });
    assert.deepEqual([gone.state, gone.wish?.sale], ["approved", null]);
    const [kept] = await act(mina.mine, gone, "back", { why: "It was a second order" });
    assert.deepEqual([kept.state, kept.wish], ["approved", null]);
    const [out] = await act(owner.mine, kept, "remove", { why: "Added twice" });
    assert.equal(out.state, "removed");
    assert.equal((await act(owner.mine, out, "reopen"))[0].state, "waiting");
  });
  test(`${where}: two people can't overwrite each other, and a set is changed whole or not at all`, async () => {
    const { owner, mina, sita } = await team(p), [a, b] = await sita.mine.add([sale(), sale()]);
    await act(mina.mine, a, "approve");
    await assert.rejects(act(owner.mine, a, "approve"), /Someone else changed/);
    await assert.rejects(act(owner.mine, [b, a], "approve"), /Someone else changed/);
    assert.equal((await owner.mine.book({ state: "waiting" })).entries[0].id, b.id);
    assert.equal((await owner.mine.history({ entry: b.id })).events.length, 1);
  });
  test(`${where}: the history can't be changed or deleted, even from inside the database`, async () => {
    const { owner } = await team(p);
    await owner.mine.add([sale()]);
    for (const q of ["update history set name = 'x'", "delete from history"]) await assert.rejects(p.sql(q), /history can not be/);
  });
  test(`${where}: each business sees only its own, and only the owner runs the team`, async () => {
    const a = await team(p), b = await team(p), [e] = await a.sita.mine.add([sale()]);
    await assert.rejects(act(b.owner.mine, e, "approve"), /not here/);
    await assert.rejects(b.owner.mine.history({ entry: e.id }), /not here/);
    assert.equal((await b.owner.mine.history({})).events.length, 0);
    await assert.rejects(b.owner.mine.dropPerson(a.sita.id), /not on your team/);
    await assert.rejects(a.sita.mine.history({}), /whole history/);
    for (const m of [a.mina.mine, a.sita.mine]) for (const go of [() => m.people(), () => m.askIn("X", "manager"), () => m.dropPerson(a.hari.id), () => m.makeKey(), () => m.addFile({ name: "x", csv: "Item,Total\nMomo,1\nMomo,2\nTea,3\nTea,4\n" })]) await assert.rejects(go(), /Only the owner/);
  });
  test(`${where}: approved sales become the owner's figures, and an AI can read them`, async () => {
    const { owner, mina, sita } = await team(p);
    await owner.mine.add(Array.from({ length: 9 }, (_, i) => sale({ item: i % 2 ? "Tea" : "Momo", day: `2027-01-0${i + 1}` })));
    assert.deepEqual((await owner.mine.home()).files, []);
    const [w] = await sita.mine.add([sale({ units: 10 })]);
    assert.deepEqual((await owner.mine.home()).files, []);
    await act(owner.mine, w, "approve");
    for (const m of [owner.mine, mina.mine]) { assert.deepEqual((await m.home()).files.map((f) => [f.id, f.rows]), [["records", 10]]); assert.match((await m.file("records")).csv, /Rs\. 1500$/); }
    assert.deepEqual((await sita.mine.home()).files, []);
    await assert.rejects(sita.mine.file("records"), /Only the owner/);
    const got = (await p.key(await owner.mine.makeKey()))!;
    assert.equal(got.files[0].name, "Sales records");
    assert.equal((await got.csv("records")).split("\n").length, 11);
  });
  test(`${where}: someone who leaves can't sign in, and what they did stays`, async () => {
    const { owner, sita, mina } = await team(p);
    await sita.mine.add([sale()]);
    await owner.mine.dropPerson(sita.id);
    assert.equal(await sita.again(), null);
    assert.deepEqual((await owner.mine.book({})).entries.map((e) => e.name), ["Sita"]);
    await owner.mine.leave(owner.password);
    assert.equal(await mina.again(), null);
  });
  test(`${where}: a bill photo stays with its sales, counts once, and can't be changed`, async () => {
    const { owner, mina, sita, hari } = await team(p), other = await team(p), photo = `data:image/jpeg;base64,/9j/${Buffer.from(word()).toString("base64")}`;
    const [a, b] = await sita.mine.add([sale(), sale()], photo);
    assert.ok(a.bill && a.bill === b.bill);
    for (const m of [owner.mine, mina.mine, sita.mine]) assert.equal(await m.billPhoto(a.bill), photo);
    for (const m of [hari.mine, other.owner.mine]) await assert.rejects(m.billPhoto(a.bill), /not here/);
    assert.deepEqual([await hari.mine.billSeen(photo), await other.owner.mine.billSeen(photo)], [1, null]);
    await assert.rejects(hari.mine.add([sale()], photo), /already added, as sale 1/);
    assert.match((await owner.mine.history({ entry: a.id })).events[0].why, /bill photo/);
    await act(sita.mine, [a, b], "remove");
    assert.equal((await sita.mine.add([sale()], photo))[0].bill, a.bill);
    for (const q of ["update bills set by = shop", "delete from bills"]) await assert.rejects(p.sql(q), /can not be/);
    await owner.mine.leave(owner.password);
    assert.equal(await sita.again(), null);
  });
  test(`${where}: a long list comes in pages`, async () => {
    const { owner } = await team(p);
    await owner.mine.add(Array.from({ length: 130 }, () => sale()));
    const one = await owner.mine.book({}), two = await owner.mine.book({ before: one.entries.at(-1)!.no });
    assert.deepEqual([one.entries.length, one.more, two.entries.length, two.more, two.entries.at(-1)!.no], [100, true, 30, false, 1]);
    const h = await owner.mine.history({}), more = await owner.mine.history({ before: h.events.at(-1)!.id });
    assert.deepEqual([h.events.length, h.more, more.events.length, more.more], [100, true, 30, false]);
  });
}
test("a sale is checked before it is kept", () => {
  assert.deepEqual(salesOf({ sales: [{ day: "2027-01-05", item: "  Chicken \n momo ", way: "", units: "1.5", each: "1,200" }] }, TODAY), [{ day: "2027-01-05", item: "Chicken momo", way: "", units: 1.5, each: 1200 }]);
  for (const [x, why] of [[{ day: "2027-02-30" }, /day/], [{ day: "2027-01-21" }, /future/], [{ item: " " }, /What was sold/], [{ units: 0 }, /How many/], [{ each: 1.5 }, /whole rupees/], [{ each: -1 }, /whole rupees/]] as const) assert.throws(() => salesOf({ sales: [{ ...sale(), ...x }] }, TODAY), why);
  assert.throws(() => salesOf({ sales: [sale(), sale({ item: "" })] }, TODAY), /Line 2/);
});
