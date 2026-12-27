# Vyom

*Vyom* means open sky.

An AI intelligence layer for small and medium businesses. It takes a sales file, looks at it from every dimension, and turns it into answers an owner can act on.

## What it does

- **Today:** start with what matters now: the last day of sales, what is safe to spend, the next bill, and what is waiting for you.
- **Insights:** open any sales file from Excel or saved as CSV, with one row for each sale, or a payment statement, which is read as payments received. See sales day by day, the next seven days, what stands out, what is moving, and the same number from every side, in eleven kinds of chart. Press a bar or drag across days, and every chart follows.
- **Dimensions:** every sale is a dot, and the same dots move between a 3D space, a flow, a spiral of weeks, clusters and a skyline.
- **Chat:** ask by typing or speaking, and name a chart if you want one ("as a donut", "race the dishes"). Every answer shows how it was worked out. Use the orb on any page, or open **Ask** for the chat on one side, its charts on the other, and your older chats.
- **Talk:** a spoken conversation. It listens, answers aloud with the chart beside it, and listens again until you hang up.
- **Nepali:** ask in Nepali, spoken or typed, and hear the answer in Nepali. The figures are taken out before translation and put back after, so no model can change one. If any go missing, the English answer is shown.
- **Records:** keep sales in Vyom without a till: say or type "5 tea at 20, 2 momo at 150", or take a photo of a paper bill. Staff add them, the owner or a manager approves them, and every step stays in a history nobody can edit.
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

1. Make a Supabase project and run the files in `supabase/migrations` once, in the order of their names.
2. Copy `.env.example` to `.env.local` and fill in `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`. Never commit `.env.local`.
3. In Supabase, under Authentication, URL Configuration, set the Site URL to `http://localhost:3400` and allow `http://localhost:3400/shop` and `http://localhost:3400/api/google/back`.
4. Restart the app.

**Signing in with Google** works with Supabase only. It needs an OAuth client from Google Cloud with `https://<project>.supabase.co/auth/v1/callback` as its redirect address. Put its ID and secret in Supabase under Authentication, Sign In / Providers, Google. The button then appears by itself.

## Bill photos and voice

Both are optional, and each needs a key of your own in `.env.local`:

| Key | What it adds | What is sent |
|---|---|---|
| `HF_TOKEN` | Reads bill photos, puts a question in simpler words when the rules don't follow it, and translates Nepali | The photo, or the question with the column names, or the answer to translate without its figures. Never the rows of a file |
| `ELEVENLABS_API_KEY` | Hears questions and reads answers aloud | The recording and the words of the answer |

The figures never come from a language model. A person checks every line read from a photo, and Vyom checks the sums. Without the keys, those buttons say they are off, and the browser's own voice is used where there is one.

## The trained forecast

This part is optional. It needs [uv](https://docs.astral.sh/uv/), and runs in a second terminal:

```
npm run forecast
```

With ten weeks of sales or more, a small pretrained model ([Chronos-2 small](https://huggingface.co/autogluon/chronos-2-small), run here in plain numpy) is mixed with a weighted average of the same weekday in past weeks. From fourteen weeks, an XGBoost model trained on that business's own past competes with it, and whichever did clearly better on six earlier weeks is used. The choice is made again whenever new sales arrive. The service gets daily totals only, and keeps nothing. Without it, the average is used.

Tested on 80 real shops that took no part in building it, four weeks each. Error a day, for the middle shop:

| | Average of past weeks | Vyom's forecast | Better on |
|---|---|---|---|
| 40 drugstores | 17.4% | **13.0%** | 92% of them |
| 40 restaurants | 51.4% | **48.5%** | 90% of them |

Uneven days stay hard to forecast, so the screen always says how far off it was, and shows nothing above 50%.

On Vercel, `api/ahead.py` runs the same forecaster next to the app.

## How it is built

Next.js, React, TypeScript and Tailwind CSS. The charts are SVG and the moving dots are drawn on a canvas, without a chart library. The figures come from calculations and written rules in `src/lib`, which the screens, the chat and the MCP server all share. [How Vyom fits together](docs/architecture.md) has a diagram and a short glossary.

| Part | Where |
|---|---|
| Reading files, answers, charts and cash calculations | `src/lib` |
| The app and the home page | `src/office`, `src/home` |
| Accounts, files, sales records, AI keys and voice | `src/server`, `src/app/api` |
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
