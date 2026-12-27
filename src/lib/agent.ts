import { addDays, decide, nextPayout, owed, type Payout, type Scenario, type Store } from "./engine.ts";
import type { View } from "./data.ts";
import { count, rs, weekday } from "./format.ts";
import { lower, sentence } from "./say.ts";
import { changed, clues, listed, runTool, type Changes, type Cut, type ToolName } from "./tools.ts";

/**
 * Turns a request in plain words into steps, runs each one on the shop's records and answers from what came back.
 * It follows written rules, not a language model: it can only do what is listed here, and it says so when it can't.
 */
export type Step = { doing: string; tool: string | null; args?: Changes & { by?: Cut }; found: string };
export type Act = { kind: "receive"; payout: Payout } | { kind: "order" } | { kind: "restart" } | { kind: "imagine"; scenario: Partial<Scenario> };
export type Answer = { /** It did not understand. */ lost?: boolean; /** A language model reworded the question first. */ guessed?: boolean; /** Translated by a language model, without the figures. */ nepali?: boolean; steps: Step[]; say: string; act?: Act; /** The changes the answer was tested with. */ tested?: Changes; /** The split of the data that shows the answer. */ view?: View; next: string[] };

const DAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const HOME = ["What can I spend today?", "What should I buy?", "Where am I losing sales?", "Who owes me money?"];

const money = (t: string) => { const m = t.match(/(?:rs\.?\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand)?\b/i); return m ? Math.round(Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1)) : null; };
const stem = (s: string) => s.toLowerCase().replace(/[^a-z]/g, "").replace(/s$/, "");

export function answer(store: Store, scenario: Scenario, request: string): Answer {
  const t = request.toLowerCase().replace(/[’']/g, "").trim(), has = (...w: string[]) => w.some((x) => new RegExp(`\\b${x}`).test(t));
  const now = decide(store, scenario), payout = nextPayout(store);
  const product = store.products.find((p) => t.split(/[^a-z-]+/).some((w) => w.length > 2 && (stem(w) === stem(p.name) || w === p.sku.toLowerCase())));
  const steps: Step[] = [];
  const look = (doing: string, tool: ToolName, args?: Step["args"]) => { const f = runTool(store, scenario, tool, args); steps.push({ doing, tool, args, found: f.said }); return f; };
  const mine = () => look("Check what is safe to spend", "safe_to_spend");

  // Things it can do, each of which can be undone.
  if (has("arrived", "received", "came in", "has paid", "have paid", "got paid", "just paid")) {
    const open = store.payouts.filter((p) => owed(p) > 0), id = t.match(/c-?(\d+)/)?.[1];
    const match = open.filter((p) => (id ? p.id === `C-${id}` : t.includes(p.courier.toLowerCase().split(" ")[0]))), amount = id ? null : money(t.replace(/c-?\d+/, ""));
    const hit = match.length > 1 && amount ? match.filter((p) => owed(p) === amount) : match;
    look("Look at the open payouts", "courier_payouts");
    if (hit.length !== 1) return { steps, say: open.length ? `Which one arrived? ${listed(open.map((p) => `${p.id} from ${p.courier} (${rs(owed(p))})`))}.` : "No payout is waiting to arrive.", next: open.slice(0, 3).map((p) => `${p.id} arrived`) };
    const p = hit[0], [after] = [decide({ ...store, cash: store.cash + owed(p), payouts: store.payouts.map((x) => (x.id === p.id ? { ...x, received: x.received + owed(x) } : x)) }, { ...scenario, payoutOn: null })];
    steps.push({ doing: `Mark ${p.id} as arrived`, tool: null, found: `${rs(owed(p))} from ${p.courier} is now cash.` });
    return { steps, say: `Done. ${rs(owed(p))} from ${p.courier} is in your cash, so ${rs(after.left)} is safe to spend.`, act: { kind: "receive", payout: p }, next: ["What should I buy?", "Who owes me money?"] };
  }
  if (has("start again", "start over", "reset")) return { steps: [{ doing: "Put the sample back", tool: null, found: "Everything is as it was at the start." }], say: "The sample is back to the start.", act: { kind: "restart" }, next: HOME };
  if (/\b(place|mark|make|send|confirm)\b.*\border(ed)?\b/.test(t) || t === "order it") {
    look("Read the buying list", "buying_list");
    if (!now.add.spend) return { steps, say: "There is nothing on the list to order today.", next: HOME };
    if (now.room > now.firm) return { steps, say: "This list counts a payout that has not arrived. Tell me when it does, and then you can order.", next: ["What can I spend today?"] };
    steps.push({ doing: "Mark the list as ordered", tool: null, found: `${rs(now.add.spend)} is now set aside for it.` });
    return { steps, say: `I marked ${listed(now.lines.filter((l) => l.add).map((l) => `${l.add} ${lower(l.product.name)}`))} as ordered. Vyom doesn't contact suppliers, so send them the list yourself.`, act: { kind: "order" }, next: ["What can I spend today?", "Who owes me money?"] };
  }

  // What if.
  const c: Changes = {}, day = DAYS.findIndex((d) => t.includes(d)), iff = has("what if", "if ", "suppose", "say ", "imagine", "and if", "only comes", "test");
  if (has("cancel") && product && /\d/.test(t)) c.cancelled = { [product.sku]: Math.min(money(t) ?? 0, now.lines.find((l) => l.product.sku === product.sku)!.demand.ordered) };
  else if (has("bill", "rent") && /\d/.test(t)) c.bill = money(t)!;
  else if (has("keep", "aside", "reserve") && /\d/.test(t)) c.keep_aside = money(t)!;
  else if (has("cash", "till", "have only", "only have", "i have") && /\d/.test(t)) c.cash = money(t)!;
  if (payout && (day >= 0 || has("tomorrow", "on time")) && (iff || has("pay", "come", "arriv", "courier", "late", "slip"))) {
    const on = has("tomorrow") ? addDays(store.today, 1) : day < 0 ? payout.due : Array.from({ length: 7 }, (_, i) => addDays(store.today, i)).find((d) => new Date(d).getUTCDay() === day)!;
    c.payout_arrives_on = on;
  }
  if (Object.keys(c).length) {
    const [s, sc] = changed(store, scenario, c), after = decide(s, sc);
    mine();
    look(c.payout_arrives_on ? `Move the payout to ${weekday(c.payout_arrives_on)}` : c.cancelled ? `Test ${Object.values(c.cancelled)[0]} cancelled ${lower(product!.name)}` : c.bill !== undefined ? `Change the bill to ${rs(c.bill)}` : c.cash !== undefined ? `Change the cash to ${rs(c.cash)}` : `Keep ${rs(c.keep_aside!)} aside`, "test_change", c);
    const same = after.left === now.left && after.lines.every((l, i) => l.add === now.lines[i].add);
    return { steps, tested: c, say: same ? `Nothing changes. You can still spend ${rs(after.left)}, because the money comes after the day you need it most.` : `${after.left === now.left ? `You can still spend ${rs(now.left)}.` : `You could spend ${rs(after.left)} instead of ${rs(now.left)}.`} ${after.add.spend ? `The list becomes ${listed(after.lines.filter((l) => l.add).map((l) => `${l.add} ${lower(l.product.name)}`))}. ` : ""}${sentence(s, sc, after)}`, next: ["What should I buy?", c.payout_arrives_on ? "What if it comes on Monday?" : "What if the courier pays on Thursday?", "Where am I losing sales?"] };
  }

  if (has("owe", "payout", "courier", "late", "chase")) {
    const f = runTool(store, scenario, "courier_payouts").data as { id: string; courier: string; owed: number; days_late: number }[], late = f.filter((p) => p.days_late);
    look("Read the courier payouts", "courier_payouts");
    return { steps, say: late.length ? `Chase ${listed(late.map((p) => `${p.courier} for ${rs(p.owed)} (${count(p.days_late, "day")} late)`))}. I haven't counted any of it as cash.` : steps[0].found, next: [...late.slice(0, 1).map((p) => `${p.id} arrived`), "What can I spend today?"] };
  }
  if (has("losing", "lose", "lost", "problem", "wrong", "insight", "cancel", "return", "sent back", "why are", "falling", "channel", "pattern")) {
    look("Split the orders by product", "break_down_orders", { by: "product" });
    look("Split them by how they were sold", "break_down_orders", { by: "channel" });
    look("Compare every combination", "find_problems");
    const top = clues(store).data[0];
    return { steps, say: top ? `Look at ${lower(top.where)}. Only ${top.stays_sold_percent}% stay sold, against ${top.everything_else_percent}% for everything else. Those ${top.lost} lost pieces would have earned ${rs(top.money_missed)}.` : steps[2].found, next: ["What should I buy?", ...(product ? [] : ["What if 13 jackets get cancelled?"])] };
  }
  if (product && has("why", "not", "about", "how many", "need")) {
    const l = now.lines.find((x) => x.product.sku === product.sku)!, d = l.demand, n = lower(product.name);
    look("Count what stays sold", "break_down_orders", { by: "product" });
    look("Read the buying list", "buying_list");
    const base = l.missing.length ? `I can't plan ${n} yet. Add the ${listed(l.missing)} first.` : `${d.ordered} ${n} were ordered and ${d.kept} stayed sold. You have ${product.stock}, so you need ${d.gap}.`;
    return { steps, say: `${base} ${l.missing.length ? "" : l.add ? `The list buys ${l.add}.` : d.gap === 0 ? "You have enough." : `The list buys none today, because the money earns more elsewhere.`}${l.held?.loses ? ` Buying ${l.held.units} more would earn you ${rs(l.held.loses)} less overall.` : ""}`, next: ["What should I buy?", "What can I spend today?"] };
  }
  if (has("buy", "restock", "list", "stock", "order")) {
    mine();
    look("Count what stays sold", "break_down_orders", { by: "product" });
    const b = look("Try every mix of packs", "buying_list"), gain = now.basket.gain - now.baseline.gain;
    return { steps, say: `${b.said}${now.add.spend ? ` It should earn ${rs(now.add.gain)}${gain > 0 ? `, ${rs(gain)} more than buying whatever was ordered most` : ""}.` : ""}`, next: [...(now.add.spend ? ["Mark it as ordered"] : []), ...store.products.filter((p) => !now.lines.find((l) => l.product.sku === p.sku)!.add).slice(0, 1).map((p) => `Why not ${lower(p.name)}?`), "What if the courier pays on Thursday?"] };
  }
  if (has("spend", "safe", "cash", "money", "afford", "today", "bill")) {
    const f = mine();
    return { steps, say: f.said, next: ["What should I buy?", "What if the courier pays on Thursday?", "Who owes me money?"] };
  }
  return { steps: [], say: "I can't help with that yet. I can check your cash, write the buying list, find where sales fall through, look at payouts and test a what-if.", next: HOME };
}
