# Vyom

An AI intelligence layer for small and medium businesses. It gives owners a clear view across every dimension, so they can decide with confidence.

Vyom was first built in a private repository. It is being published here in parts, starting with the front end.

## Run it

Needs Node 22.13 or newer.

```
npm install
npm run dev      # http://localhost:3400 is the home page, /shop is the app
npm test
```

## What it does

- **Insights:** open any sales file saved as CSV, with one row for each sale. See sales day by day, the next seven days, what stands out, what is moving, and the same number from every side, in eleven kinds of chart. Press a bar or drag across days, and every chart follows.
- **Dimensions:** every sale is a dot, and the same dots move between a 3D space, a flow, a spiral of weeks, clusters and a skyline.
- **Chat:** ask by typing or speaking, and name a chart if you want one ("as a donut", "race the dishes"). Every answer shows how it was worked out. Keep it along the bottom or beside the page.
- **Cash:** how much is safe to spend today, and what to restock with it.
- **Connect AI:** Claude, or any AI that speaks MCP, can ask Vyom for the figures:

```
claude mcp add --transport http vyom http://localhost:3400/api/mcp
```

## Good to know

- Your file is read in the browser and never saved.
- The figures come from calculations and written rules, not from a language model.
- The next seven days are the average of the same weekday over up to six past weeks. It is tried on the last two weeks first, and the screen says how far off it was.
- The four sample businesses are made up.
- Accounts, saved files and the trained forecast are not in this repository yet.

## Footage

All from Mixkit, each clip marked "Mixkit Stock Video Free License" on its own page: 40225, 34500, 40213, 40226, 40211, 51012, 1384, 42131, 42137, 39930, 4136, 50998, 41160, 18263, 51102, 26108, 4396, 4695. `scripts/make_film.py` cuts them into the files in `public/film`.
