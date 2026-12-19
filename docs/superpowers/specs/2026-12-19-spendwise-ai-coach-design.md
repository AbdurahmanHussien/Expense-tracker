# SpendWise AI Coach and Tracking Improvements

Date: 2026-12-19

## Intent

SpendWise is a personal Expo expense tracker. The owner wants the app to notice heavy spending and talk back with funny, SAY-style notifications, plus a set of tracking fixes and daily-help features. The jokes should come from online AI. There is no paid Gemini subscription, so the design uses the free Gemini API tier.

## Why

Plain alerts such as “Keep an eye on your budget” are easy to ignore. SAY’s roast notifications work because they use real numbers and a sharp, funny voice. SpendWise already detects high spend, but the copy is dry, several numbers are wrong, and there is no AI.

## Goals

1. Fix local dates and currency conversion so alerts and scores use the right day and EGP totals.
2. After a risky expense, send one funny AI notification in the current app language.
3. Keep working when Gemini is offline, over quota, or has no key: fall back to a local alert.
4. Add a Settings screen, bill-due pushes, daily safe-to-spend, and Arabic names for default categories.
5. Later: in-app AI chat, then voice add, then optional bank SMS import.

## Non-goals

- No paid Gemini plan is required.
- No backend server in this project.
- No bank login.
- No shipping the API key in source, git, screenshots, or docs.
- SMS import and voice add are planned, but they ship after the coach, chat, and daily-help work.

## Anti-goals

- Do not roast every small coffee. That wastes free quota and trains the user to ignore alerts.
- Do not send the full transaction history, photos, notes, or account names that are not needed.
- Do not hardcode the key the owner pasted in chat. That key is exposed and must be rotated.

## Constraints

- App: React Native 0.81, Expo SDK 54, SQLite, i18next EN/AR, local notifications.
- AI: Gemini Developer API, free tier, owner’s key stored only on device.
- Model: `gemini-3.5-flash-lite`. Free Flash models are about 20 requests/day; Flash-Lite is about 500/day and 15/minute. Limits can change; the app must survive `429`.
- Free-tier Gemini content may be used by Google to improve products. The Settings screen must say that a short spending summary is sent to Google.
- Dates in Egypt (UTC+2 in December) must use the local calendar day, not `toISOString()`.
- Multi-currency: convert transaction amounts to EGP with the existing rate before budget, anomaly, insight, and health math.
- All user-facing strings go through `t()`.
- The owner asked for full planning of the whole set. Work ships in phases, each usable alone.

## Approaches considered

1. **Owner API key on the phone (picked).** Key lives in Settings / AsyncStorage. App calls Gemini directly. Fits a personal app with no server. Key can be extracted from the device, which is acceptable for personal use.
2. **Small backend holding the key.** Safer for a public app. Needs hosting and accounts. Rejected for now.
3. **On-device joke templates only.** Private and offline. Rejected because the owner asked for online AI.

Within Gemini, Flash-Lite is the free-tier pick. Newer Flash models are too tightly capped for daily use without billing.

## What the owner decided

- Funny notifications should come from online AI, not templates.
- Use Gemini.
- No paid subscription.
- Plan the full improvement set, not only the roast alerts.

## Phase order

1. Correct numbers: local dates, EGP conversion, one alert pipeline.
2. AI roast notifications, Settings key + toggle, offline fallback.
3. Settings screen, bill pushes, safe-to-spend, Arabic default categories.
4. AI chat.
5. Voice add, then optional SMS import.

## Phase 1 — Correct numbers

### Local dates

Add `getLocalDateString(date)` in `utils/date.js` that formats `YYYY-MM-DD` from local year/month/day.

Use it everywhere a calendar day is stored or compared:

- `utils/date.js` `getFormattedDate`
- `screens/ManageTransaction.js` save path
- `utils/anomalyDetection.js`
- `screens/RecurringTransactions.js` `nextDueDate`
- `screens/BillReminders.js` mark-paid date
- `screens/SavingsWallets.js` today / gold date defaults

Parse stored `YYYY-MM-DD` as local dates when loading transactions if needed so “today” checks stay stable.

### EGP conversion

Create a small helper, for example `amountInEgp(tx, accounts, exchangeRate)`, and use it in:

- `screens/ManageTransaction.js` budget totals
- `utils/anomalyDetection.js`
- `components/ExpensesOutput/InsightsCard.js` budget spent
- `components/ExpensesOutput/HealthScoreCard.js` income, expenses, budget spent

If the USD rate is missing: convert every EGP expense, exclude USD amounts from budget, anomaly, insight, and health totals, skip AI jokes that need a full total, and still fire alerts from the EGP portion. Do not treat a raw USD number as EGP.

### One alert pipeline

Replace the current burst of budget + daily + category + large notifications with one decision after save:

1. Collect signals: budget 80/100, daily 2x/3x, category spike, large transaction.
2. If none fire, send nothing.
3. If any fire, send one notification.
4. Recurring auto-log in `App.js` must run the same checks after each auto-logged expense.
5. Fire only when a signal first becomes true, or when it escalates: budget 80% to 100%, or daily 2x to 3x. Do not roast every later expense while the same signal stays true. Persist the last fired level per signal per local day / month so app restarts do not repeat it.

## Phase 2 — AI roast notifications

### When AI is called

Call Gemini only when at least one spending signal fires after a new expense, including recurring auto-log. Edits do not roast.

### Payload

Send a short summary only:

- language (`en` or `ar`)
- expense amount in EGP, category name, description
- today’s total, daily average, ratio
- category month total vs usual
- budget limit, spent, remaining if a budget exists
- signal list (`budget_100`, `daily_3x`, …)

Do not send photos, full history, or the API key in the prompt body.

### Prompt behavior

The model returns JSON: `{ "title": "...", "body": "..." }`.

Rules:

- Funny, sharp, SAY-like, never cruel about identity.
- Tell the user to stop or slow down when spend is high.
- Use the real numbers.
- Title max ~40 characters, body max ~140.
- Match the requested language. Arabic should sound natural, including Egyptian if the app language is Arabic.

### Settings for AI

Until the full Settings screen exists, add AI controls on the Accounts settings footer:

- toggle: AI roast notifications, default on once a key is saved
- secure-enough text field for the Gemini key, stored in AsyncStorage under `spendwise.geminiApiKey`
- short privacy note: a spending summary is sent to Google; free-tier content may be used to improve Google products

The key from chat is never written into the repo. After rotation, the owner pastes the new key in the app.

### Fallback

If there is no key, no network, timeout, invalid JSON, or `429`:

- send the existing local translated alert for the strongest signal
- do not retry in a loop

### Notification copy

One notification. Title and body come from AI when available, otherwise from local strings. Keep the current high-spend meaning, with a firmer “stop / slow down” tone in the fallback lines too.

## Phase 3 — Daily help

### Settings screen

New stack screen `Settings`, opened from a gear on Accounts (and reachable if the account list is empty). Move backup, theme, language, biometric lock, and AI key/toggle here.

### Bill pushes

When the app opens, if a bill is due today or tomorrow and is still active, send one local notification per bill per day. Store last-notified date in AsyncStorage so it does not repeat on every launch.

Mark Paid must silence that bill for the rest of the local month. Add `last_paid_month` (`YYYY-MM`) on `bill_reminders`. A bill paid this month gets no due push.

### Safe to spend

On Analytics, show today’s safe-to-spend:

- If any monthly budgets exist: remaining pool this month divided by days left in the month, including today.
- Remaining pool = sum of category budget limits, minus spend in those budgeted categories, minus unbudgeted expense spend this month. Overspend in one category reduces the pool. Clamp the daily figure at 0.
- If no budgets exist: hide the card.

Use EGP conversion. Show spent today next to the allowance.

### Arabic default categories

Keep English names in SQLite for defaults. Display with `t("categories.defaults.<key>")` when `is_default` is true. Custom categories keep the user’s name.

## Phase 4 — AI chat

New stack screen `AskSpendWise` from Analytics.

- Suggested prompts: where did my money go, what’s left this month, roast me.
- Same key, same model, same summary style, plus a compact month snapshot.
- Free-tier cap: 30 chat requests per local day, then a clear limit message.
- Answers in the app language.
- No chat history stored in SQLite in v1; keep the current session in memory only.

## Phase 5 — Hands-free logging

### Voice add

On the add-transaction screen, a mic button. Speech to text on device if available; otherwise skip with a message. Parse “150 food” / Arabic equivalents into amount, category guess, description. User confirms before save.

### SMS import (Android only, last)

Opt-in. Read bank-like SMS, extract amount/merchant, user confirms before save. iOS is out of scope. This phase needs a separate privacy review before build.

## Builder calls

- Store the Gemini key in AsyncStorage, not SecureStore, to avoid a new native dependency. Acceptable for a personal device.
- Use REST `generateContent` with `fetch`, no new AI SDK.
- Request timeout: 8 seconds.
- Chat daily counter key: `spendwise.aiChatCount.YYYY-MM-DD`.
- Default AI roasting on only after a key is saved.
- Re-alert only on first trigger or escalation, not on every later expense.
- Missing USD rate: skip USD amounts rather than treating them as EGP.
- Mark Paid stores `last_paid_month` and silences that bill until next month.
- Safe-to-spend uses one shared remaining pool, including unbudgeted spend, clamped at 0.

## Success

- An expense logged after local midnight counts as today.
- A USD expense moves budget and anomaly totals by the EGP equivalent.
- A risky expense produces one funny notification in the app language when Gemini works.
- With no key or no network, the user still gets one local alert.
- The leaked key is not in the repository.
