# How Vyom fits together

A sales file goes in, plain functions in `src/lib` work out the figures, and every way of asking uses those same functions. That is why the screens, the chat and a connected AI give the same numbers.

```mermaid
flowchart LR
  file["Sales file (Excel or CSV)"] --> read["readTable<br/>src/lib/data.ts"]
  plan["Cash plan"] --> engine["decide<br/>src/lib/engine.ts"]
  read --> table["Findings, charts, forecast<br/>src/lib"]
  table --> screens["Screens<br/>src/office"]
  table --> chat["Chat<br/>src/lib/reply.ts"]
  table --> mcp["MCP server<br/>/api/mcp"]
  engine --> screens
  engine --> chat
  engine --> mcp
  mcp <--> ai["Claude or another AI"]
```

The chat follows written rules, not a language model. A connected AI only asks for figures and explains them. With `HF_TOKEN` set, a model may put a question in simpler words, and the rules still work out the answer.

## Where to look

| To change | Start in |
|---|---|
| How a file is read, or what stands out | `src/lib/data.ts` |
| Charts and the daily forecast | `src/lib/charts.ts`, `src/lib/board.ts` |
| Safe cash, the buying list and what-ifs | `src/lib/engine.ts`, `src/lib/tools.ts` |
| What the chat understands | `src/lib/ask.ts`, `src/lib/agent.ts`, `src/lib/reply.ts` |
| The tools an AI can call | `src/lib/mcp.ts`, `src/lib/explore.ts`, `src/lib/tools.ts` |
| The app and the home page | `src/office`, `src/home` |
| Accounts, saved files and keys | `src/server`, `src/app/api` |

## Where accounts and files are kept

- **Without an account,** a file is read in the browser and is gone when the page closes. For ten weeks or more, only its daily totals go to the server, for the trained forecast.
- **With an account,** files, the cash plan and the AI key are kept in one of two places. `src/server/vault.ts` gives both the same shape, so the rest of the app doesn't need to know which is in use.

| | On this computer | In Supabase |
|---|---|---|
| Used when | Nothing is set up | `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` are filled in |
| Code | `src/server/db.ts` | `src/server/cloud.ts` |
| Kept in | `data/vyom.db`, a SQLite file | The tables in `supabase/migrations` |
| Accounts kept apart by | A user id in every query | Row level security in the database |

## Sales records

`src/lib/records.ts` says who may do what with a sale: staff add, the owner or a manager approves, and an approved sale changes only with a reason. `src/server/book.ts` keeps them on this computer and `supabase/migrations` does the same in Supabase. `src/server/book.test.ts` runs one set of tests on both. Only approved sales reach the charts, the chat and a connected AI.

## When the trained forecast is used

1. Under 28 days of sales, there is no forecast.
2. From 28 days, `board.ts` uses a weighted average of the same weekday in past weeks.
3. From 70 days, `ahead.ts` also sends the daily totals to the Python service in `forecast`. It averages that forecast with one from a pretrained model, `forecast/chronos.py`.
4. From 98 days, an XGBoost model trained on the shop's own past competes too. Another way takes over only if it is more than 5% better on six earlier weeks, on both measures of error in `forecast/models.py`.
5. If the service is off or slow, the average stays.

Whichever is used, it is first tried on the last two weeks. If it was off by more than half, no forecast is shown.

## Words used in the code

- **Dimension:** a column to split sales by, such as item, weekday or how it was sold.
- **Measure:** what is counted or added up, such as total sales or the share cancelled.
- **Finding:** one group that is clearly different from the rest. It shows what goes together, not a cause.
- **Cash plan:** the cash, next bill, money kept aside, products, orders and payouts behind the Cash page. It is called `Store` in the code.
- **Payout:** money a courier has collected for orders and still has to pass on.
