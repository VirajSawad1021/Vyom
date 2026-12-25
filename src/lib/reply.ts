import { answer, type Answer } from "./agent.ts";
import { askData, questions } from "./ask.ts";
import { groupsOf, type Table } from "./data.ts";
import { nextPayout, type Scenario, type Store } from "./engine.ts";
import { listed } from "./tools.ts";

const CASH = /\b(i|we) (buy|spend|order|afford|restock)\b|\bsafe\b|\bowe|payout|courier pays|\bbill is\b|order it|as ordered|arrived|keep .*aside|start (again|over)|\bwhat if\b|^why not/i;

/**
 * One place to ask. Questions about cash and stock go to the cash plan; everything else is answered from the table that is open.
 * `plan` says whose cash plan this is: the sample clothes shop's, the owner's own, or none.
 */
export function reply(store: Store, scenario: Scenario, table: Table | null, q: string, plan: "sample" | "own" | null): Answer {
  const cash = CASH.test(q), more = table ? questions(table) : [];
  const money = () => { const a = answer(store, scenario, q); return nextPayout(store) ? a : { ...a, next: a.next.filter((n) => !/courier pays|comes on/.test(n)) }; };
  if (plan === "own" && /start (again|over)|reset/i.test(q)) return { steps: [], say: "That only resets the sample. Your own plan stays as it is.", next: more.slice(0, 3) };
  if (plan && cash) return money();
  const data = table && askData(table, q);
  if (data) return data;
  if (cash) return { steps: [], say: table?.sample ? `${table.name} has only its ${table.what} here, with no cash, bills or stock, so I can't answer that. The clothes shop, ${store.shop}, shows how it works.` : "I don't know your cash yet. Fill in your cash and your next bill on Cash, and I can work that out.", next: more.slice(0, 3) };
  const a = plan ? money() : null;
  if (a?.steps.length || (a && !table)) return a;
  return table ? { steps: [], say: `I couldn't match that to ${table.name}. I can split its ${table.what} by ${listed(groupsOf(table).map((c) => c.name.toLowerCase()))}.`, next: more.slice(0, 4), lost: true } : { steps: [], say: "Add a sales file first, and I can answer questions about it.", next: [] };
}
