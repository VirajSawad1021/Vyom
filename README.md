# Vyom

*Vyom* means open sky.

An AI intelligence layer for small and medium businesses. It takes a sales file, looks at it from every dimension, and turns it into answers an owner can act on.

## What it does

- **Insights:** open any sales file saved as CSV, with one row for each sale. See sales day by day, the next seven days, what stands out, what is moving, and the same number from every side, in eleven kinds of chart. Press a bar or drag across days, and every chart follows.
- **Dimensions:** every sale is a dot, and the same dots move between a 3D space, a flow, a spiral of weeks, clusters and a skyline.
- **Chat:** ask by typing or speaking, and name a chart if you want one ("as a donut", "race the dishes"). Every answer shows how it was worked out. Keep it along the bottom or beside the page.
- **Cash:** how much is safe to spend today, and what to restock with it.
- **Connect AI:** Claude, or any AI that speaks MCP, can ask Vyom for the figures.

Four sample businesses are included to explore: a café, a grocery, a salon and a clothes shop.

To use your own sales, see [how to prepare a sales file](docs/sales-file.md). It comes with an example file.

## Run it

Needs Node 22.13 or newer.

```
npm install
npm run dev
```

Open http://localhost:3400 for the home page, or http://localhost:3400/shop for the app.

The [setup guide](docs/setup.md) covers each step on Windows, macOS and Linux, and fixes for common problems.

To connect Claude Code while it runs:

```
claude mcp add --transport http vyom http://localhost:3400/api/mcp
```

[Connect an AI to Vyom](docs/mcp.md) explains each tool, with example questions.

Run the tests with `npm test`.

## Accounts and saved files

This works without any setup. Accounts, files, cash plans and AI keys are kept in one SQLite file on your computer, `data/vyom.db`, which Git ignores. Passwords, sessions and AI keys are only stored as hashes.

To keep them in Supabase instead:

1. Make a Supabase project and run the file in `supabase/migrations` once.
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Never commit `.env.local`.
3. In Supabase, under Authentication, URL Configuration, set the Site URL to `http://localhost:3400` and allow `http://localhost:3400/shop`.
4. Restart the app.

## The trained forecast

This part is optional. It needs [uv](https://docs.astral.sh/uv/), and runs in a second terminal:

```
npm run forecast
```

With fourteen weeks of sales or more, an XGBoost model trained on that business's own past competes with a weighted average of the same weekday in past weeks. It is used only when it is clearly better on six earlier weeks. The service gets daily totals only, and keeps nothing. Without it, the average is used.

## How it is built

Next.js, React, TypeScript and Tailwind CSS. The charts are SVG and the moving dots are drawn on a canvas, without a chart library. The figures come from calculations and written rules in `src/lib`, which the screens, the chat and the MCP server all share. [How Vyom fits together](docs/architecture.md) has a diagram and a short glossary.

| Part | Where |
|---|---|
| Reading files, answers, charts and cash calculations | `src/lib` |
| The app and the home page | `src/office`, `src/home` |
| Accounts, files, plans and AI keys | `src/server`, `src/app/api` |
| Supabase tables and access rules | `supabase/migrations` |
| The trained forecast | `forecast` |

## Contributing

Pick an open issue and leave a comment so two people don't work on the same one. Make a branch, keep the change small, and open a pull request against `main`. Before you do, run:

```
npm test
npm run lint
npm run typecheck
npm run build
```
