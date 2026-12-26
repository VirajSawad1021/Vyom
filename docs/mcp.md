# Connect an AI to Vyom

Claude, or any AI that speaks MCP, can ask Vyom for figures through seven tools. The tools only read. None of them changes a file, a cash plan or an account.

## Connect it

1. Start Vyom with `npm run dev`. It has to stay running while the AI uses it.
2. In Claude Code, run this once:

   ```
   claude mcp add --transport http vyom http://localhost:3400/api/mcp
   ```

   In another MCP app, add a server with the address `http://localhost:3400/api/mcp`. Run this way, only apps on the same computer can reach it. On the live site, copy the address shown on the Connect AI page.
3. Start a new conversation and ask "What stands out at the grocery?"

## With a key and without one

| | Without a key | With your key |
|---|---|---|
| `describe_data`, `find_insights`, `split_data` | The four samples, or a table you paste | Your saved files too. The newest one is used unless you name another |
| `safe_to_spend`, `buying_list`, `courier_payouts`, `test_change` | The sample clothes shop, Urban Threads | The cash plan saved in your account |

To use your own files, create an account in the app, open **Connect AI** and press **Make my key**. The page then shows the command with the key in it:

```
claude mcp add --transport http vyom http://localhost:3400/api/mcp --header "Authorization: Bearer YOUR_KEY"
```

If you already added Vyom without a key, run `claude mcp remove vyom` first.

- Anyone with the key can read that business's files and cash plan, so never put it in a screenshot, an issue or a commit.
- Vyom shows the key once and keeps only a hash of it. If you lose it, make a new one. The old one stops working.
- You can turn the key off on the same page.

## The tools

Every answer is one plain sentence, then the figures behind it as JSON. The answers below are real ones from the samples, with the JSON shortened.

### Looking at sales

These three share the same ways to choose a table:

- `shop`: a sample, one of `cafe`, `grocery`, `salon` or `clothes`. Without a key, it is `cafe` if you leave it out.
- `csv`: any table as CSV text, up to 2 million characters. It is not stored.
- `file`: one of your saved files, by name. Only with a key.

#### `describe_data`

What is in a table: what it can be split by, and what can be measured. An AI should start here, because the other two tools need these names.

- **Ask:** "What can you tell me about the grocery's sales?"
- **Inputs:** only the table.

```
Corner Grocery: 960 purchases. They can be split by date, day of the week, month, time of day, item, category, customer and paid by.

{"rows":960,"measure":["Sales","Quantity","Profit","Average quantity", ...],"not_used":["Bill no"],"made_up_sample":true, ...}
```

#### `find_insights`

What is clearly different from the rest. It compares every group, alone and in pairs. The findings show what goes together, not what causes it.

- **Ask:** "What stands out at the café?"
- **Inputs:** only the table.

```
Evening, delivery app: 29% of orders are marked cancelled or sent back. For everything else it is 8%. Evening brings 54% of the sales, more than everything else together.

{"findings":[{"finding":"Evening, delivery app: 29% of orders ...","rows":170,"split_by":["Time of day","Sold through"]}, ...], ...}
```

#### `split_data`

One measure, split by one or two columns.

- **Ask:** "Which dishes sell most at the café's tables?"
- **Inputs**, all optional:
  - `measure`: what to measure, such as `Sales`
  - `by`: the column to split by, such as `Dish`
  - `and`: a second column to split by
  - `only`: keep only some rows, such as `{"Sold through": "Table"}`

```
Within Table: Thakali set brings the most sales: Rs. 47,520 (30%). Next are Momo, Rs. 36,660 (23%); Pizza, Rs. 31,850 (20%).

{"measure":"Sales","by":"Dish","only":{"Sold through":"Table"},"groups":[{"name":"Thakali set","value":47520,"rows":72}, ...], ...}
```

A share, such as `Cancelled or sent back`, comes back as a part of 1 in the JSON: `0.294` is 29%.

### Cash and restocking

These use the cash plan, in Nepali rupees. The sample plan is always on 5 January 2027.

#### `safe_to_spend`

How much can go on stock today, after the next bill and the money kept aside. It also gives the cash left on each of the next days.

- **Ask:** "How much can Urban Threads spend today?"
- **Inputs:** none.

```
Rs. 18,000 is safe to spend. Friday's bill is covered, and you still keep Rs. 10,000 aside.

{"today":"2027-01-05","cash":48000,"next_bill":{"name":"Supplier bill","amount":20000,"due":"2027-01-08"},"keep_aside":10000,"safe_to_spend":18000, ...}
```

#### `buying_list`

What to restock with that money, in whole packs. It also compares the list with buying whatever was ordered most.

- **Ask:** "What should Urban Threads buy, and why not T-shirts?"
- **Inputs:** none.

```
Buy 8 jackets and 6 jeans for Rs. 18,000.

{"items":[{"code":"JKT","name":"Jackets","buy":8,"needed":10,"on_shelf":14,"likely_to_stay_sold":24, ...}, ...],"spend":18000,"should_earn":10600,"buying_most_ordered_first_would_earn":9500}
```

#### `courier_payouts`

What couriers, customers and card companies still owe, and how late each payment is.

- **Ask:** "Which courier should I call first?"
- **Inputs:** none.

```
You are owed Rs. 10,100. Rs. 4,100 of it is late.

[{"id":"C-12","courier":"Valley Courier","owed":850,"due":"2026-12-28","days_late":8}, ...]
```

#### `test_change`

Today's plan next to a what-if. Nothing is saved.

- **Ask:** "What if the courier pays on Thursday?"
- **Inputs**, all optional:
  - `payout_arrives_on`: count the next payout as arriving on this day, `YYYY-MM-DD`, from today to seven days ahead
  - `cash`, `bill`, `keep_aside`: other amounts, in whole rupees
  - `cancelled`: cancelled pieces for each product code, such as `{"JKT": 13}`

```
Safe to spend goes from Rs. 18,000 to Rs. 24,000. Buy 10 jackets, 6 jeans and 6 T-shirts for Rs. 24,000.

{"before":{"safe_to_spend":18000, ...},"after":{"safe_to_spend":24000,"leans_on_unpaid_payout":true,"note":"Only if Valley Courier pays by Thursday. If it is late, you would be Rs. 6,000 short.", ...}}
```

## When something goes wrong

| The AI says | What to do |
|---|---|
| It can't connect | Check that `npm run dev` is still running and that http://localhost:3400/shop opens |
| "This key does not work any more" | Make a new key under Connect AI, then add Vyom to your AI again |
| "This business has no saved files yet" | Sign in to Vyom and add a sales file, or ask about a sample |
| "No cash plan is saved yet" | Open **Cash** in Vyom and fill in your cash and your next bill |
| "There is no "Colour" to split by" | Use one of the column names it lists. `describe_data` gives them all |
