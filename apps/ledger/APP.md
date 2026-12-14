# Ledger (ledger)

Read `help/database.md` with `app_help(app_id="ledger", topic="database")` before using `db_sql` with `database="ledger"`. Check relationships and revision fields before writing. No open window is required.


A skeuomorphic black leather passbook: leather spine + gold-stamped title, metal binding,
cream ledger pages + blue watermark pattern, dot-matrix printer font.
Browse by month (◄ ►, can't go past the current month), a single transactions table,
double-click a row inline to edit, one entry row at the bottom to record.


## Data

`ledger__transactions`: one row per entry. `type` income/expense, `amount` the amount,
`note` a description, `date` stored as `YYYY-MM-DDT12:00:00` (grouped by month via
`substr(date,1,7)`). The ledger starts empty.

## Interface

- Header: month navigation + summary box (this month's income / expense / balance).
- Ledger table: date / note / withdrawn / deposited / action. Expenses are recorded in the
  "Withdrawn" column (red), income in the "Deposited" column (green); double-click a cell to
  edit date/note/amount, fill in the bottom row and press Enter to add an entry, hover to reveal
  delete. Trailing blank rows keep the passbook look.
