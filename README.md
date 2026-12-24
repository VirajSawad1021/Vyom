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

## Run it

Needs Node 22.13 or newer.

```
npm install
npm run dev
```

Open http://localhost:3400 for the home page, or http://localhost:3400/shop for the app.

To connect Claude Code while it runs:

```
claude mcp add --transport http vyom http://localhost:3400/api/mcp
```

Run the tests with `npm test`.

## How it is built

Next.js, React, TypeScript and Tailwind CSS. The charts are SVG and the moving dots are drawn on a canvas, without a chart library. The figures come from calculations and written rules in `src/lib`, which the screens, the chat and the MCP server all share.
