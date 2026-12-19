# SpendWise USD Feel and One-Way Transfer

Date: 2026-12-19

## Intent

The owner is paid in USD, converts a chunk to EGP from time to time, then spends from the EGP account. At month end the total looks large, but during the month the EGP numbers do not feel like the dollars that were earned. Transfer today asks for a description and both accounts every time.

## Why

Spending is logged in EGP, so the dollar value disappears after conversion. The owner wants to feel spend in USD while it is happening, see the month in dollars, get a mid-month warning, and convert with almost no form filling.

## Goals

1. Make transfer always USD → EGP, with accounts chosen automatically and a generated description.
2. Show the USD equivalent next to every EGP expense amount.
3. Show a this-month card: USD received, USD converted, EGP spent, and that spend in USD.
4. Send one mid-month alert when conversion or spending is ahead of last month.
5. Keep stored expenses in the account currency. USD figures are display math from the current rate.

## Non-goals

- No change to how expenses are saved.
- No storing a frozen USD amount on each expense.
- No support in this work for more than one USD account or more than one EGP account.
- No AI for these numbers.

## Anti-goals

- Do not require a typed transfer description.
- Do not ask the owner to pick from/to accounts when there is one USD account and one EGP account.
- Do not hide the EGP amount. Show EGP and USD together.
- Do not send the mid-month alert more than once per local month.

## Constraints

- App: React Native 0.81, Expo SDK 54, SQLite, i18next EN/AR with RTL.
- `transactions.description` is `NOT NULL`, so a transfer still stores a generated description.
- USD to EGP uses the existing live/cached rate. If there is no rate, hide the USD equivalent rather than inventing one.
- Dates use the local calendar day.
- Wallet-linked expenses stay out of Analytics totals, same as today.
- All user-facing strings go through `t()`.
- Mid-month means local day 15 or later.

## Approaches considered

1. **Auto transfer, live USD display, month card, one mid-month alert (picked).** Fits the owner's one-USD / one-EGP setup. Amounts stay current with the rate.
2. **Transfer and USD labels first, month card and alert later.** Faster, but the month-end surprise remains.
3. **Save a USD snapshot on each expense.** Rejected: the rate changes, so the saved figure goes stale.

## What the owner decided

- Wants all three helps: USD beside spend, month counter, mid-month alert.
- Transfer is always USD to EGP.
- Transfer does not need a typed description.
- Transfer should not ask for accounts every time.
- There is one USD account and one EGP account.
- Convert a chunk from time to time, then spend in EGP.
- The pain is reaching month end and finding spend was high without feeling it.

## Design

### Transfer

Opening a new transfer selects the USD account as from and the EGP account as to.

The amount field is in USD. The conversion panel shows the EGP received amount with the current rate.

Description is not shown as a required field. On save, store `USD → EGP` as the description, or the Arabic equivalent when the app language is Arabic.

If the USD account, the EGP account, or the rate is missing, do not save. Show a clear error.

Editing an old transfer keeps the saved accounts and description.

Same-currency transfer is out of this flow. The owner's transfer is always cross-currency.

### USD beside EGP spend

On expense rows, if the account is EGP and a rate exists, show the EGP amount and `≈ $X`.

USD expenses keep showing USD only.

If there is no rate, show EGP only.

Use the current rate, not a rate from the expense date.

### Month card

On Analytics, for the current local month, show:

- USD income this month
- USD converted to EGP this month, from transfers whose from-account is USD and to-account is EGP
- EGP expenses this month
- Those EGP expenses converted to USD with the current rate

If there is no rate, show the USD income and converted amounts, and hide the USD equivalent of EGP spend.

Wallet-linked expenses stay excluded.

### Mid-month alert

On app open, if the local day is 15 or later, and this alert has not been sent for the current local month:

- Compare this month's USD→EGP converted amount with last month's, up to the same day of month.
- Compare this month's EGP expenses, in USD, with last month's, up to the same day of month.
- If either this-month figure is higher than last month's, send one local notification in the app language.

If last month has no comparable data, do not send.

Store the last notified local month so it does not repeat.

The notification names the higher figure: converted dollars, spent dollars, or both.

This alert is separate from the existing risky-expense roast.

## What's left to the builder

- File names and helper signatures.
- Exact card and row styling, matching existing screens.
- Tests for auto transfer defaults, USD conversion display math, month totals, and the once-per-month alert gate.

## Success

- A new transfer opens as USD → EGP, saves with only amount and date, and records the generated description.
- An EGP expense of 500 shows about `$10` when the rate is 50.
- Analytics shows this month's USD received, USD converted, EGP spent, and USD equivalent of that spend.
- On day 15 or later, if this month is ahead of last month, one notification is sent, and opening the app again that month does not send it again.
