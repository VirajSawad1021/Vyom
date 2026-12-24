import assert from "node:assert/strict";
import test from "node:test";
import { slice } from "./board.ts";
import { worth } from "./data.ts";
import { dots, layout, lostOf, order, paint, SHAPES, sides } from "./shapes.ts";
import { SHOPS, shopTable } from "./shops.ts";

const sidesFor = (t: ReturnType<typeof shopTable>) => { const { rest, end } = order(t); return (shape: string) => (shape === "flow" ? [...rest.slice(0, 3), ...(end ? [end] : [])] : rest.slice(0, 3)); };

test("every row is one dot in every shape, on a wide and a narrow screen", () => {
  for (const { id } of SHOPS) {
    const t = shopTable(id), d = dots(t), by = sidesFor(t);
    for (const shape of SHAPES) for (const wide of [0.7, 1.6]) {
      const s = layout(t, d, { shape, by: by(shape), wide });
      assert.equal(s.on.reduce((a, b) => a + b, 0), t.rows.length, `${id} ${shape}`);
      for (let i = 0; i < d.rows.length; i++) {
        assert.ok([0, 1, 2].every((k) => Number.isFinite(s.pos[i * 3 + k])) && s.size[i] > 0, `${id} ${shape} dot ${i}`);
        assert.ok(Math.abs(s.pos[i * 3]) <= wide * 1.02 && Math.abs(s.pos[i * 3 + 1]) <= 1, `${id} ${shape} ${wide}: dot ${i} is off the stage`);
      }
      assert.ok(s.said.length > 20);
      if (shape !== "flow") assert.equal(s.groups.reduce((a, g) => a + g.n, 0), t.rows.length);
    }
  }
});

test("the space finds the café's late deliveries", () => {
  const t = shopTable("cafe"), s = layout(t, dots(t), { shape: "space", by: ["Time of day", "Sold through"], wide: 1.4 }), g = s.groups[s.hot];
  assert.deepEqual(g.only, { "Time of day": "Evening", "Sold through": "Delivery app" });
  assert.equal(g.lost, worth(slice(t, null, g.only).rows, lostOf(t)!));
  assert.match(s.said, /29% .*Everywhere else it is 8%/);
});

test("in the flow, each place is as tall as its rows and streams add up to it", () => {
  const t = shopTable("cafe"), s = layout(t, dots(t), { shape: "flow", by: ["Time of day", "Sold through", "Outcome"], wide: 1.6 }), tall = (e: [number, number]) => e[0] - e[1];
  const first = s.groups.slice(0, 3);
  for (const g of first) assert.ok(Math.abs(g.r / first[0].r - g.n / first[0].n) < 0.01);
  const joined = s.flow!.streams.filter((x) => x.x0 === s.flow!.xs[0]).reduce((a, x) => a + tall(x.a), 0), stood = first.reduce((a, g) => a + g.r * 2, 0);
  assert.ok(Math.abs(joined - stood) < 0.06);
  assert.ok(s.flow!.streams.some((x) => x.bad));
});

test("a taller tower has more rows, and the spiral stacks each day by its rows", () => {
  const t = shopTable("grocery"), sky = layout(t, dots(t), { shape: "skyline", by: ["Category", "Day of the week"], wide: 1.6 });
  const top = sky.groups.map((_, g) => Math.max(...[...sky.of].flatMap((x, i) => (x === g ? [sky.pos[i * 3 + 1]] : [])))), byRows = sky.groups.map((g, i) => [g.n, top[i]]).sort((a, b) => a[0] - b[0]);
  for (let i = 1; i < byRows.length; i++) assert.ok(byRows[i][1] >= byRows[i - 1][1] - 1e-6);
  const spiral = layout(t, dots(t), { shape: "spiral", by: [], wide: 1.6 });
  assert.match(spiral.said, /^Saturday is your fullest day, with about 34 purchases/);
  assert.equal(spiral.groups.length, 42);
});

test("a filter takes dots away without repainting the rest", () => {
  const t = shopTable("cafe"), d = dots(t), s = layout(t, d, { shape: "clusters", by: ["Dish"], wide: 1.5, only: { "Sold through": "Table" } });
  d.rows.forEach((r, i) => assert.equal(s.on[i], r["Sold through"] === "Table" ? 1 : 0));
  assert.equal(paint(t, d, "Dish").names.length, 5);
  assert.ok(sides(t).includes("Outcome"));
  assert.equal(layout(t, d, { shape: "space", by: ["Dish"], wide: 1, only: { Dish: "Soup" } }).said, "No orders match all of that.");
});

test("a long file shows fewer dots and still counts every row", () => {
  const t = shopTable("cafe"), big = { ...t, rows: Array.from({ length: 12 }, () => t.rows.map((r) => ({ ...r }))).flat() }, d = dots(big), s = layout(big, d, { shape: "space", by: ["Time of day", "Sold through", "Dish"], wide: 1.4 });
  assert.ok(d.rows.length <= 2400 && d.each === 5);
  assert.equal(s.groups.reduce((a, g) => a + g.n, 0), big.rows.length);
});

test("it starts with sides that say different things, and never calls Others the biggest", () => {
  const t = shopTable("grocery"), { rest, hue } = order(t);
  assert.deepEqual(rest.slice(0, 3), ["Time of day", "Category", "Paid by"]);
  assert.equal(hue, "Category");
  for (const shape of ["space", "skyline", "clusters"] as const) assert.doesNotMatch(layout(t, dots(t), { shape, by: ["Item", "Customer"], wide: 1.5 }).said, /others/i);
});

test("a week keeps all of its days", () => {
  const t = shopTable("cafe"), s = layout(t, dots(t), { shape: "space", by: ["Dish", "Day of the week"], wide: 1.5 });
  assert.equal(s.box!.y!.ticks.length, 7);
  assert.equal(s.box!.y!.ticks.at(-1)!.text, "Sunday");
});
