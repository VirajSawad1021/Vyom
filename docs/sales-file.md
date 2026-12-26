# Prepare a sales file

Vyom reads any Excel (`.xlsx`) or CSV file with one heading for each column and one row for each sale. It works for any kind of business.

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

A column that is different on nearly every row, or that only counts the bills, is left out, because it can't group anything.

## Check these first

- **Each row is one sale.** A title above the headings and a total on the last row are left out for you. Delete any totals in between, or they are counted as sales.
- **Dates include the year.** `2027-01-05` and `5 Jan 2027` both work.
- **Day comes before month.** `5/1/2027` is read as 5 January, unless another date in the file, such as `1/25/2027`, shows that the month comes first.
- **Dates are in the AD calendar.** Nepali (BS) dates are not converted: `10/09/2083` is read as the year 2083 AD.
- **Decimals use a point.** `12.50` is a number, but `12,50` is not.
- **Customer details are only what you need.** Vyom doesn't need phone numbers or addresses, so it is safer to delete those columns.

## How much history the forecast needs

| Days from the first sale to the last | What you get |
|---|---|
| Under 28 | No forecast. Everything else works |
| 28 or more | The next seven days, from the same weekday in past weeks |
| 70 or more (10 weeks) | A pretrained model joins in, if the [optional forecaster](../README.md#the-trained-forecast) is running |
| 98 or more (14 weeks) | A model trained on your own sales can take over, if it does clearly better |

The forecast needs a date column. Vyom first tries it on the last two weeks, and shows no forecast if it was off by more than half. If your file covers more than 120 days, choose 28, 14 or 7 days on Insights to see it.

## Excel and Google Sheets

Open an `.xlsx` file as it is. Vyom reads the sheet with the most rows, and skips hidden sheets. An older `.xls` file, or one with a password, has to be saved again as `.xlsx` or CSV first.

In Google Sheets, choose **File**, **Download**, then **Microsoft Excel (.xlsx)** or **Comma-separated values (.csv)**.

## No sales file yet?

Create an account and open **Records**. Say or type what was sold, such as "5 tea at 20, 2 momo at 150", or take a photo of a paper bill. Check the lines, and add them. They become your sales file.

Always check what a photo or a voice was read as. Untidy handwriting is the hardest to read.

## Error messages

| Message | How to fix it |
|---|---|
| This is an older or password-protected Excel file. In Excel, choose Save as and pick .xlsx or CSV, without a password. | Do what it says, then open the new file |
| This Excel file has no rows to read. | Check that the sheet with the sales is not hidden |
| This doesn't look like a table. Save it as CSV with one heading for each column. | The file is empty, has one column, or has no headings |
| This file has headings but not enough rows to compare. | Add at least two sales |
| There is nothing to compare by in this file. It needs a column that repeats, such as product, customer or date. | Every column is a number or different on each row. Add an item or a date |
| This file has more than 50,000 rows. Export a shorter period and try again. | Export fewer months |
| This file is over 10 MB. Export a shorter period and try again. | Export fewer months, or delete columns you don't need |
| You have 50 files saved. Delete one to make room. | Delete a file from the menu at the top left |
| Your saved files are full, at 50 MB. Delete one to make room. | The same. This limit applies only when accounts are kept in Supabase |

**The file opens but looks wrong?** If there are no daily charts, the dates were not understood. If the amounts are missing from the list of things to measure, fewer than nine in ten could be read as numbers.
