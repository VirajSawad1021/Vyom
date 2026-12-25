# Prepare a sales file

Vyom reads any CSV file with one heading for each column and one row for each sale. It works for any kind of business.

[example-sales.csv](example-sales.csv) is a made-up bakery you can open in the app to see how it works. It starts like this:

| Date | Time | Item | Category | Quantity | Amount | Sold through | Outcome |
|---|---|---|---|---|---|---|---|
| 2026-10-05 | 10:18 | Dinner rolls | Bread | 2 | Rs. 120 | Counter | Sold |
| 2026-10-05 | 10:29 | Cupcake | Cakes | 3 | Rs. 360 | Phone | Sold |

## Columns that help

A file needs at least two columns, and one of them has to repeat, such as an item, a customer or a date. Each column below adds more. Use clear English headings like these, because Vyom uses words such as Amount and Profit to tell the columns apart.

| Column | What it adds | How to write it |
|---|---|---|
| **Date** | Sales by day, weekday and month, and the forecast | `2027-01-05` is safest. `5/1/2027` works too |
| **Time** | Morning, afternoon and evening | `14:30` or `2:30 pm`, in its own column or after the date |
| **Item**, category | What sells most, and what is growing or shrinking | The same spelling every time |
| **Amount** | Sales in money | `450`, `1,200` or `Rs. 1,200`. With `Rs.`, answers are shown in rupees |
| **Profit** | Items that sell a lot but earn little | The same as the amount |
| **Sold through** | Compares the counter, phone, delivery app and so on | One word or phrase for each way |
| **Outcome** | Where sales are lost | Words such as `Cancelled`, `Returned` or `No-show` for the lost ones |

A column that is different on nearly every row, such as a bill number, is left out, because it can't group anything.

## Check these first

- **Headings are on the first row.** Delete any title or empty rows above them.
- **Each row is one sale.** Delete total rows, or they are counted as sales.
- **Dates are numbers.** `5 Jan 2027` is read as a word, not a date.
- **Day comes before month.** `5/1/2027` is read as 5 January, unless another date in the file, such as `1/25/2027`, shows that the month comes first.
- **Dates are in the AD calendar.** Nepali (BS) dates are not converted: `10/09/2083` is read as the year 2083 AD.
- **Decimals use a point.** `12.50` is a number, but `12,50` is not.
- **Customer details are only what you need.** Vyom doesn't need phone numbers or addresses, so it is safer to delete those columns.

## How much history the forecast needs

| Days from the first sale to the last | What you get |
|---|---|
| Under 28 | No forecast. Everything else works |
| 28 or more | The next seven days, from the same weekday in past weeks |
| 98 or more (14 weeks) | A model trained on your own sales can take over, if the [optional forecaster](../README.md#the-trained-forecast) is running and it does clearly better |

The forecast needs a date column. Vyom first tries it on the last two weeks, and shows no forecast if it was off by more than half. If your file covers more than 120 days, choose 28, 14 or 7 days on Insights to see it.

## Save an Excel sheet as CSV

1. Open the sheet with the sales. Only the open sheet is saved.
2. Choose **File**, then **Save As** or **Save a Copy**.
3. Pick **CSV UTF-8 (Comma delimited)**, which keeps Nepali letters.
4. Save, and open the new `.csv` file in Vyom. If Excel warns that some features will be lost, that is fine: your Excel file stays as it was.

In Google Sheets, choose **File**, **Download**, **Comma-separated values (.csv)**.

## Error messages

| Message | How to fix it |
|---|---|
| This is an Excel file. In Excel, choose Save as and pick CSV, then try again. | Follow the steps above |
| This doesn't look like a table. Save it as CSV with one heading for each column. | The file is empty, has one column, or has a title above the headings. Put the headings on the first row |
| This file has headings but not enough rows to compare. | Add at least two sales |
| There is nothing to compare by in this file. It needs a column that repeats, such as product, customer or date. | Every column is a number or different on each row. Add an item or a date |
| This file has more than 50,000 rows. Export a shorter period and try again. | Export fewer months |
| This file is over 10 MB. Export a shorter period and try again. | Export fewer months, or delete columns you don't need |
| You have 50 files saved. Delete one to make room. | Delete a file from the menu at the top left |
| Your saved files are full, at 50 MB. Delete one to make room. | The same. This limit applies only when accounts are kept in Supabase |

**The file opens but looks wrong?** If there are no daily charts, the dates were not understood. If the amounts are missing from the list of things to measure, fewer than nine in ten could be read as numbers.
