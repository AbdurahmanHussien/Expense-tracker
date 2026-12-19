# SpendWise AI Coach Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix SpendWise date and currency math, then add Gemini roast notifications, daily-help features, and AI chat, using the free Flash-Lite tier.

**Architecture:** Pure helpers own dates, EGP conversion, spend signals, safe-to-spend, bill due checks, and Gemini calls. UI screens call those helpers. One alert pipeline replaces the current burst of notifications. The Gemini key stays in AsyncStorage and never enters git.

**Tech Stack:** React Native 0.81, Expo SDK 54, expo-sqlite, expo-notifications, AsyncStorage, i18next, Jest for pure JS helpers, Gemini REST `generateContent`.

**Spec:** `docs/superpowers/specs/2026-12-19-spendwise-ai-coach-design.md`

## Global Constraints

- App: React Native 0.81, Expo SDK 54, SQLite, i18next EN/AR, local notifications.
- AI: Gemini Developer API, free tier, owner’s key stored only on device.
- Model: `gemini-3.5-flash-lite`. Free Flash models are about 20 requests/day; Flash-Lite is about 500/day and 15/minute. Limits can change; the app must survive `429`.
- Free-tier Gemini content may be used by Google to improve products. The Settings screen must say that a short spending summary is sent to Google.
- Dates in Egypt (UTC+2 in December) must use the local calendar day, not `toISOString()`.
- Multi-currency: convert transaction amounts to EGP with the existing rate before budget, anomaly, insight, and health math.
- All user-facing strings go through `t()`.
- No paid Gemini plan is required.
- No backend server in this project.
- No shipping the API key in source, git, screenshots, or docs.
- Store the Gemini key in AsyncStorage under `spendwise.geminiApiKey`, not SecureStore.
- Use REST `generateContent` with `fetch`, no new AI SDK.
- Request timeout: 8 seconds.
- Chat daily counter key: `spendwise.aiChatCount.YYYY-MM-DD`.
- Default AI roasting on only after a key is saved.
- Re-alert only on first trigger or escalation, not on every later expense.
- Missing USD rate: skip USD amounts rather than treating them as EGP.
- Mark Paid stores `last_paid_month` and silences that bill until next month.
- Safe-to-spend uses one shared remaining pool, including unbudgeted spend, clamped at 0.
- Phase 5 voice add and SMS import are out of this plan. SMS needs a separate privacy review first.

## Scope Check

The spec covers five phases. Phases 1–4 ship in this plan, each leaving the app usable. Phase 5 is a later plan.

## File Structure

- Create: `utils/date.js` helpers stay here; add local format/parse.
- Create: `utils/money.js` — EGP conversion that can return `null`.
- Create: `utils/spendSignals.js` — collect and escalate spend signals.
- Create: `utils/alertState.js` — persist last fired signal levels.
- Create: `utils/gemini.js` — Gemini REST client.
- Create: `utils/roast.js` — payload, prompt, parse, fallback.
- Create: `utils/safeToSpend.js` — daily allowance math.
- Create: `utils/bills.js` — due-today/tomorrow and paid-this-month checks.
- Create: `utils/categoryLabel.js` — default category display names.
- Create: `components/UI/AiCoachSettings.js` — key + toggle, reused by Accounts then Settings.
- Create: `screens/Settings.js`
- Create: `screens/AskSpendWise.js`
- Create: `components/ExpensesOutput/SafeToSpendCard.js`
- Create: `__tests__/*.test.js` and `jest.config.js`
- Modify: `package.json`, date call sites, anomaly/budget/insight/health math, `ManageTransaction.js`, `App.js`, `Accounts.js`, `Analytics.js`, `BillReminders.js`, `database.js`, category name displays, `locales/en.json`, `locales/ar.json`

## Review Focus

- An expense saved at 00:30 local time in UTC+2 must count as today, not yesterday; pin in Task 2.
- A 10 USD expense with no exchange rate must not count as 10 EGP; pin in Task 4.
- A second expense on a day already at 3x daily average must not send another roast; pin in Task 6.
- Gemini `429`, timeout, missing key, or invalid JSON must still produce one local fallback alert; pin in Task 9.
- Mark Paid must stop that bill’s due push for the rest of the local month; pin in Task 13.

---

### Task 1: Jest harness for pure helpers

**Files:**
- Create: `jest.config.js`
- Create: `__tests__/smoke.test.js`
- Modify: `package.json`

**Interfaces:**
- Consumes: none
- Produces: `npm test` runs Jest on `__tests__/**/*.test.js`

- [ ] **Step 1: Write the failing test**

```js
// __tests__/smoke.test.js
test("jest runs", () => {
  expect(1 + 1).toBe(2);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npm test`
Expected: FAIL because `test` script / Jest is missing

- [ ] **Step 3: Add Jest**

Add devDependency `jest`. Add script `"test": "jest"`. Create `jest.config.js` with `testEnvironment: "node"` and `testMatch: ["**/__tests__/**/*.test.js"]`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npm test`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json jest.config.js __tests__/smoke.test.js
git commit -m "chore: add Jest for SpendWise helper tests"
```

---

### Task 2: Local calendar dates

**Files:**
- Modify: `utils/date.js`
- Modify: `utils/database.js`
- Modify: `screens/ManageTransaction.js`
- Modify: `utils/anomalyDetection.js`
- Modify: `screens/RecurringTransactions.js`
- Modify: `screens/BillReminders.js`
- Modify: `screens/SavingsWallets.js`
- Modify: `screens/AllExpenses.js`
- Test: `__tests__/date.test.js`

**Interfaces:**
- Consumes: none
- Produces:
  - `getLocalDateString(date?: Date): string` → `YYYY-MM-DD` from local year/month/day
  - `parseLocalDate(ymd: string): Date` → local midnight for that calendar day
  - `getFormattedDate(date: Date): string` → same as `getLocalDateString`
  - `fetchTransactions()` maps `row.date` with `parseLocalDate`

- [ ] **Step 1: Write the failing test**

```js
const { getLocalDateString, parseLocalDate, getFormattedDate } = require("../utils/date");

test("00:30 local stays on the local calendar day", () => {
  const d = new Date(2026, 11, 20, 0, 30, 0);
  expect(getLocalDateString(d)).toBe("2026-12-20");
  expect(getFormattedDate(d)).toBe("2026-12-20");
});

test("parseLocalDate keeps the stored day", () => {
  const d = parseLocalDate("2026-12-20");
  expect(d.getFullYear()).toBe(2026);
  expect(d.getMonth()).toBe(11);
  expect(d.getDate()).toBe(20);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/date.test.js -v`
Expected: FAIL with `getLocalDateString` not defined

- [ ] **Step 3: Implement local date helpers and replace UTC day strings**

In `utils/date.js` implement `getLocalDateString` and `parseLocalDate`. Make `getFormattedDate` call `getLocalDateString`.

Replace calendar-day `toISOString().slice(0, 10)` / `split("T")[0]` used as a transaction or due day in:

- `screens/ManageTransaction.js` save path
- `utils/anomalyDetection.js`
- `screens/RecurringTransactions.js` `nextDueDate`
- `screens/BillReminders.js` mark-paid date
- `screens/SavingsWallets.js` today / gold date defaults
- `screens/AllExpenses.js` CSV date

Leave timestamp fields such as `created_at: new Date().toISOString()` unchanged.

In `fetchTransactions()`, parse `row.date` with `parseLocalDate(row.date)` instead of `new Date(row.date)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/date.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/date.js utils/database.js utils/anomalyDetection.js screens/ManageTransaction.js screens/RecurringTransactions.js screens/BillReminders.js screens/SavingsWallets.js screens/AllExpenses.js __tests__/date.test.js
git commit -m "fix: store and compare local calendar dates"
```

---

### Task 3: EGP conversion that can skip USD

**Files:**
- Create: `utils/money.js`
- Test: `__tests__/money.test.js`

**Interfaces:**
- Consumes: none
- Produces:
  - `amountInEgp(amount: number, currency: string, rate: number | null): number | null`
  - `txAmountInEgp(tx: { amount: number, account_id: number }, accounts: Array<{ id: number, currency?: string }>, rate: number | null): number | null`
  - `sumTxInEgp(transactions, accounts, rate): { total: number, skippedUsd: boolean }`

- [ ] **Step 1: Write the failing test**

```js
const { amountInEgp, txAmountInEgp, sumTxInEgp } = require("../utils/money");

test("EGP stays EGP", () => {
  expect(amountInEgp(100, "EGP", null)).toBe(100);
});

test("USD converts with the rate", () => {
  expect(amountInEgp(10, "USD", 50)).toBe(500);
});

test("USD without a rate is skipped, not treated as EGP", () => {
  expect(amountInEgp(10, "USD", null)).toBeNull();
});

test("sum skips USD when rate is missing", () => {
  const accounts = [{ id: 1, currency: "EGP" }, { id: 2, currency: "USD" }];
  const txs = [
    { amount: 100, account_id: 1 },
    { amount: 10, account_id: 2 },
  ];
  expect(sumTxInEgp(txs, accounts, null)).toEqual({ total: 100, skippedUsd: true });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/money.test.js -v`
Expected: FAIL because `utils/money.js` does not exist

- [ ] **Step 3: Implement `utils/money.js`**

`amountInEgp`: EGP returns `amount`; USD with a truthy rate returns `amount * rate`; otherwise `null`.  
`txAmountInEgp`: look up `account.currency || "EGP"`.  
`sumTxInEgp`: add only non-null conversions; set `skippedUsd` if any tx returned `null`.

Do not change `convertToEgp` display behavior in this task.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/money.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/money.js __tests__/money.test.js
git commit -m "feat: add EGP conversion that skips USD without a rate"
```

---

### Task 4: Use EGP totals in alerts and scores

**Files:**
- Modify: `utils/anomalyDetection.js`
- Modify: `screens/ManageTransaction.js`
- Modify: `components/ExpensesOutput/InsightsCard.js`
- Modify: `components/ExpensesOutput/HealthScoreCard.js`
- Test: `__tests__/anomalyDetection.test.js`

**Interfaces:**
- Consumes: `txAmountInEgp`, `sumTxInEgp`, `getLocalDateString`
- Produces:
  - `detectDailyAnomaly(transactions, newTransaction, accounts, exchangeRate, now = new Date())`
  - `detectCategoryAnomaly(transactions, categoryId, newAmountEgp, accounts, exchangeRate, now = new Date())`
  - `detectLargeTransaction(transactions, newTransaction, accounts, exchangeRate)`
  - Budget save math in `ManageTransaction.js` uses EGP sums and skips `null` USD amounts

- [ ] **Step 1: Write the failing test**

```js
const { detectDailyAnomaly } = require("../utils/anomalyDetection");

function expense(id, amount, account_id, date) {
  return { id, type: "expense", amount, account_id, date, category_id: 1 };
}

test("USD daily total uses the exchange rate", () => {
  const now = new Date(2026, 11, 20, 12, 0, 0);
  const accounts = [{ id: 1, currency: "USD" }];
  const history = [];
  for (let i = 1; i <= 6; i++) {
    history.push(expense(i, 2, 1, new Date(2026, 11, 10 + i)));
  }
  const todayTx = expense(99, 20, 1, now);
  const result = detectDailyAnomaly(history, todayTx, accounts, 50, now);
  expect(result).not.toBeNull();
  expect(result.todayTotal).toBe(1000);
});

test("USD without a rate does not treat 10 USD as 10 EGP", () => {
  const now = new Date(2026, 11, 20, 12, 0, 0);
  const accounts = [{ id: 1, currency: "USD" }];
  const history = [];
  for (let i = 1; i <= 6; i++) {
    history.push(expense(i, 100, 1, new Date(2026, 11, 10 + i)));
  }
  const todayTx = expense(99, 10, 1, now);
  const result = detectDailyAnomaly(history, todayTx, accounts, null, now);
  expect(result).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/anomalyDetection.test.js -v`
Expected: FAIL because detectors still add raw `tx.amount`

- [ ] **Step 3: Convert detector and score math to EGP**

Update the three detectors to convert with `txAmountInEgp`. Add optional `now` to the daily and category detectors so tests can freeze the calendar day. If the new expense converts to `null`, return `null`.

In `ManageTransaction.js`, budget previous/new totals use EGP conversion and skip `null` amounts.

In `InsightsCard.js` budget spent and `HealthScoreCard.js` income, expenses, and budget spent, use `txAmountInEgp` / `sumTxInEgp`. Pass `accounts` and `exchangeRate` into HealthScoreCard (Analytics already has them).

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/anomalyDetection.test.js __tests__/money.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/anomalyDetection.js screens/ManageTransaction.js components/ExpensesOutput/InsightsCard.js components/ExpensesOutput/HealthScoreCard.js screens/Analytics.js __tests__/anomalyDetection.test.js
git commit -m "fix: use EGP totals in budgets, anomalies, insights, and health score"
```

---

### Task 5: Spend signals and one-alert decision

**Files:**
- Create: `utils/spendSignals.js`
- Create: `utils/alertState.js`
- Test: `__tests__/spendSignals.test.js`

**Interfaces:**
- Consumes: detectors from Task 4, `getLocalDateString`
- Produces:
  - Signal ids: `budget_80`, `budget_100`, `daily_2x`, `daily_3x`, `category_high`, `large_transaction`
  - `collectSpendSignals(input): Array<{ id: string, level: number, categoryId?: number }>`
  - `pickStrongestSignal(signals): signal | null` order: `budget_100` > `daily_3x` > `large_transaction` > `category_high` > `budget_80` > `daily_2x`
  - `filterNewOrEscalated(signals, state, today, month): signals`
  - `loadAlertState(): Promise<object>`
  - `saveAlertState(state): Promise<void>`
  - AsyncStorage key: `spendwise.alertState`

- [ ] **Step 1: Write the failing test**

```js
const { collectSpendSignals, filterNewOrEscalated, pickStrongestSignal } = require("../utils/spendSignals");

test("budget crossing 100 beats a daily 2x", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 90, newTotal: 120, limit: 100, categoryId: 1 },
    dailyAnomaly: { ratio: 2.1 },
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(pickStrongestSignal(signals).id).toBe("budget_100");
});

test("already fired daily_3x does not fire again the same day", () => {
  const signals = [{ id: "daily_3x", level: 3 }];
  const state = { daily: { date: "2026-12-20", level: 3 } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual([]);
});

test("daily 2x can escalate to 3x", () => {
  const signals = [{ id: "daily_3x", level: 3 }];
  const state = { daily: { date: "2026-12-20", level: 2 } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual(signals);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/spendSignals.test.js -v`
Expected: FAIL because `utils/spendSignals.js` does not exist

- [ ] **Step 3: Implement signal collection, escalation, and persistence**

`collectSpendSignals` maps budget previous/new totals onto `budget_80` / `budget_100`, daily ratio `>= 3` → `daily_3x` else `>= 2` → `daily_2x`, plus category and large flags.

`filterNewOrEscalated`:
- daily: same local date and `level <= stored` → drop; higher level → keep
- budget: same month + category and `level <= stored` → drop
- category_high: same month + category already stored → drop
- large_transaction: keep only for this new expense; no daily memory required

`alertState.js` reads/writes JSON in AsyncStorage. If storage fails, treat state as `{}`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/spendSignals.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/spendSignals.js utils/alertState.js __tests__/spendSignals.test.js
git commit -m "feat: collect spend signals and suppress repeat alerts"
```

---

### Task 6: One local notification pipeline

**Files:**
- Modify: `utils/notifications.js`
- Modify: `screens/ManageTransaction.js`
- Modify: `App.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Test: `__tests__/spendSignals.test.js`

**Interfaces:**
- Consumes: Task 5 helpers, `scheduleAnomalyNotification(title, body)`
- Produces:
  - `evaluateExpenseAlerts(args): Promise<{ signals, strongest } | null>`
  - `notifySpendAlert({ title, body }): Promise<void>`
  - Fallback keys: `anomaly.stopDailyTitle`, `anomaly.stopDailyBody`, `anomaly.stopBudgetTitle`, `anomaly.stopBudgetBody`, `anomaly.stopCategoryTitle`, `anomaly.stopCategoryBody`, `anomaly.stopLargeTitle`, `anomaly.stopLargeBody`

- [ ] **Step 1: Write the failing test**

Add to `__tests__/spendSignals.test.js`:

```js
test("no signals means no alert", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 10, newTotal: 20, limit: 100, categoryId: 1 },
    dailyAnomaly: null,
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([]);
  expect(pickStrongestSignal(signals)).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails or still passes the empty case**

Run: `npx jest __tests__/spendSignals.test.js -v`
Expected: the new empty-signal case PASS after Task 5; if `collectSpendSignals` currently returns budget noise, FAIL until fixed

- [ ] **Step 3: Wire one notification after new expenses**

Add `evaluateExpenseAlerts` in `utils/spendSignals.js` that loads state, collects signals, filters escalations, saves new levels, and returns the strongest remaining signal.

In `ManageTransaction.js`, for new expenses only, replace the separate budget and anomaly notification calls with one `evaluateExpenseAlerts` call. If a strongest signal exists, send one local notification using the new firmer fallback strings.

In `App.js`, after each auto-logged recurring expense, run the same pipeline.

Fallback English copy must tell the user to stop or slow down, for example:
- daily: title `Slow down`, body `You already spent {{ratio}}x your usual day. Stop for today.`
- budget 100: title `Budget blown`, body `{{category}} is over the limit. Stop spending there.`

Add matching Arabic strings.

Edits still do not alert.

- [ ] **Step 4: Run tests**

Run: `npx jest __tests__/spendSignals.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/spendSignals.js utils/notifications.js screens/ManageTransaction.js App.js locales/en.json locales/ar.json __tests__/spendSignals.test.js
git commit -m "feat: send one local spend alert after a risky expense"
```

---

### Task 7: Gemini client

**Files:**
- Create: `utils/gemini.js`
- Test: `__tests__/gemini.test.js`

**Interfaces:**
- Consumes: none
- Produces:
  - `GEMINI_MODEL = "gemini-3.5-flash-lite"`
  - `GEMINI_TIMEOUT_MS = 8000`
  - `generateGeminiText({ apiKey, prompt, fetchImpl, timeoutMs }): Promise<{ ok: true, text: string } | { ok: false, reason: "no_key" | "timeout" | "http" | "quota" | "empty" }>`

- [ ] **Step 1: Write the failing test**

```js
const { generateGeminiText } = require("../utils/gemini");

test("missing key does not call fetch", async () => {
  const fetchImpl = jest.fn();
  const result = await generateGeminiText({ apiKey: "", prompt: "hi", fetchImpl });
  expect(result).toEqual({ ok: false, reason: "no_key" });
  expect(fetchImpl).not.toHaveBeenCalled();
});

test("429 becomes quota", async () => {
  const fetchImpl = jest.fn(async () => ({ ok: false, status: 429, json: async () => ({}) }));
  const result = await generateGeminiText({ apiKey: "test-key", prompt: "hi", fetchImpl });
  expect(result).toEqual({ ok: false, reason: "quota" });
});

test("reads candidate text", async () => {
  const fetchImpl = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ candidates: [{ content: { parts: [{ text: "{\"title\":\"Hi\",\"body\":\"There\"}" }] } }] }),
  }));
  const result = await generateGeminiText({ apiKey: "test-key", prompt: "hi", fetchImpl });
  expect(result.ok).toBe(true);
  expect(result.text).toContain("Hi");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/gemini.test.js -v`
Expected: FAIL because `utils/gemini.js` does not exist

- [ ] **Step 3: Implement `generateGeminiText`**

POST `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent` with header `x-goog-api-key`. Body: `{ contents: [{ parts: [{ text: prompt }] }] }`. Abort after 8000 ms. Map 429 to `quota`. Never log the API key. Tests pass `fetchImpl`; production uses global `fetch`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/gemini.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/gemini.js __tests__/gemini.test.js
git commit -m "feat: add Gemini Flash-Lite REST client"
```

---

### Task 8: Roast payload, parse, and fallback

**Files:**
- Create: `utils/roast.js`
- Test: `__tests__/roast.test.js`

**Interfaces:**
- Consumes: `generateGeminiText`, `pickStrongestSignal`
- Produces:
  - `buildRoastSummary(input): object` with only: `language`, `amountEgp`, `category`, `description`, `todayTotal`, `avgDaily`, `ratio`, `categoryMonthTotal`, `categoryUsual`, `budgetLimit`, `budgetSpent`, `budgetRemaining`, `signals`
  - `buildRoastPrompt(summary): string`
  - `parseRoastResponse(text): { title: string, body: string } | null`
  - `composeSpendNotification({ summary, apiKey, t, generate }): Promise<{ title: string, body: string, source: "ai" | "fallback" }>`

- [ ] **Step 1: Write the failing test**

```js
const { buildRoastSummary, parseRoastResponse, composeSpendNotification } = require("../utils/roast");

test("summary omits photos and history", () => {
  const summary = buildRoastSummary({
    language: "en",
    amountEgp: 800,
    category: "Food",
    description: "Dinner",
    todayTotal: 800,
    avgDaily: 200,
    ratio: 4,
    signals: ["daily_3x"],
    photos: ["secret.jpg"],
    history: [{ amount: 1 }],
  });
  expect(summary.photos).toBeUndefined();
  expect(summary.history).toBeUndefined();
  expect(summary.amountEgp).toBe(800);
});

test("invalid JSON falls back", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3 },
    apiKey: "k",
    t,
    generate: async () => ({ ok: true, text: "not json" }),
  });
  expect(result.source).toBe("fallback");
});

test("quota falls back", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3 },
    apiKey: "k",
    t,
    generate: async () => ({ ok: false, reason: "quota" }),
  });
  expect(result.source).toBe("fallback");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/roast.test.js -v`
Expected: FAIL because `utils/roast.js` does not exist

- [ ] **Step 3: Implement roast helpers**

Prompt must ask for JSON `{ "title", "body" }`, funny SAY-like tone, real numbers, stop/slow down when spend is high, title ≤ 40 chars, body ≤ 140 chars, and the summary language.

`parseRoastResponse` accepts raw JSON or a fenced ```json block. Reject missing title/body.

`composeSpendNotification` uses AI text when parse succeeds; otherwise fallback `t()` strings from Task 6 based on the strongest signal.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/roast.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/roast.js __tests__/roast.test.js
git commit -m "feat: build Gemini roast prompts with local fallback"
```

---

### Task 9: AI key, toggle, and roast on alert

**Files:**
- Create: `components/UI/AiCoachSettings.js`
- Modify: `screens/Accounts.js`
- Modify: `screens/ManageTransaction.js`
- Modify: `App.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Test: `__tests__/roast.test.js`

**Interfaces:**
- Consumes: `composeSpendNotification`, `evaluateExpenseAlerts`
- Produces:
  - AsyncStorage `spendwise.geminiApiKey`
  - AsyncStorage `spendwise.aiRoastEnabled` (`"true"` / `"false"`)
  - `getAiCoachSettings(): Promise<{ apiKey: string, enabled: boolean }>`
  - After a new-or-escalated signal, one notification using AI when enabled and a key exists

- [ ] **Step 1: Write the failing test**

```js
test("disabled AI uses fallback even with a key", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["budget_100"] },
    apiKey: "k",
    enabled: false,
    t,
    generate: async () => ({ ok: true, text: "{\"title\":\"AI\",\"body\":\"Nope\"}" }),
  });
  expect(result.source).toBe("fallback");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/roast.test.js -v`
Expected: FAIL until `enabled` is honored

- [ ] **Step 3: Add settings controls and call Gemini from the alert pipeline**

Honor `enabled` in `composeSpendNotification`. Default enabled to true only after a key is saved.

`AiCoachSettings` shows:
- roast toggle
- key field (`secureTextEntry`)
- privacy note that a short spending summary is sent to Google and free-tier content may be used to improve Google products

Put `AiCoachSettings` on the Accounts settings footer for this task.

When `evaluateExpenseAlerts` returns a strongest signal, load AI settings, build the summary from the saved expense and detector numbers, call `composeSpendNotification`, then send one notification.

Do not write any real API key into source, tests, or docs. Tests use `"k"` or `"test-key"`.

- [ ] **Step 4: Run tests**

Run: `npx jest __tests__/roast.test.js __tests__/gemini.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/UI/AiCoachSettings.js screens/Accounts.js screens/ManageTransaction.js App.js utils/roast.js locales/en.json locales/ar.json __tests__/roast.test.js
git commit -m "feat: send Gemini roast notifications with a local fallback"
```

---

### Task 10: Settings screen

**Files:**
- Create: `screens/Settings.js`
- Modify: `App.js`
- Modify: `screens/Accounts.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`

**Interfaces:**
- Consumes: `DatabaseBackup`, `ThemeToggle`, `LanguageSelector`, `SecurityToggle`, `AiCoachSettings`
- Produces: stack route `Settings`

- [ ] **Step 1: Write the failing test**

This task is UI wiring. Add a helper test only if a pure function is extracted. Otherwise verify by reading the navigator: `Settings` is registered and Accounts no longer renders backup/theme/language/lock/AI controls inline.

- [ ] **Step 2: Confirm Settings is missing**

Check `App.js` for `name="Settings"`. Expected: absent before this task.

- [ ] **Step 3: Add the screen and gear entry**

Create `screens/Settings.js` with the five moved controls. Register it in `App.js` with the same modal preset as other stack screens. On Accounts, add a gear that navigates to `Settings`, including the empty-account state. Remove the moved controls from the Accounts footer.

- [ ] **Step 4: Verify navigation registration**

Confirm `App.js` imports `Settings` and registers `name="Settings"`. Confirm Accounts footer no longer mounts `DatabaseBackup`, `ThemeToggle`, `SecurityToggle`, `LanguageSelector`, or `AiCoachSettings`.

- [ ] **Step 5: Commit**

```bash
git add screens/Settings.js screens/Accounts.js App.js locales/en.json locales/ar.json
git commit -m "feat: move app preferences onto a Settings screen"
```

---

### Task 11: Safe to spend

**Files:**
- Create: `utils/safeToSpend.js`
- Create: `components/ExpensesOutput/SafeToSpendCard.js`
- Modify: `screens/Analytics.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Test: `__tests__/safeToSpend.test.js`

**Interfaces:**
- Consumes: `sumTxInEgp`, `getLocalDateString`
- Produces:
  - `computeSafeToSpend({ budgets, transactions, categories, accounts, exchangeRate, now }): { visible: boolean, daily: number, spentToday: number }`

- [ ] **Step 1: Write the failing test**

```js
const { computeSafeToSpend } = require("../utils/safeToSpend");

test("hides when there are no budgets", () => {
  const result = computeSafeToSpend({
    budgets: [],
    transactions: [],
    accounts: [],
    exchangeRate: null,
    now: new Date(2026, 11, 20),
  });
  expect(result.visible).toBe(false);
});

test("divides remaining pool by days left, including today", () => {
  const result = computeSafeToSpend({
    budgets: [{ category_id: 1, monthly_limit: 3100 }],
    transactions: [
      { type: "expense", amount: 100, account_id: 1, category_id: 1, date: new Date(2026, 11, 2) },
    ],
    accounts: [{ id: 1, currency: "EGP" }],
    exchangeRate: null,
    now: new Date(2026, 11, 20),
  });
  // December has 31 days; days left including 20 Dec = 12; remaining 3000; daily 250
  expect(result.visible).toBe(true);
  expect(result.daily).toBe(250);
});

test("unbudgeted spend reduces the pool and daily clamps at 0", () => {
  const result = computeSafeToSpend({
    budgets: [{ category_id: 1, monthly_limit: 100 }],
    transactions: [
      { type: "expense", amount: 80, account_id: 1, category_id: 1, date: new Date(2026, 11, 2) },
      { type: "expense", amount: 50, account_id: 1, category_id: 2, date: new Date(2026, 11, 3) },
    ],
    accounts: [{ id: 1, currency: "EGP" }],
    exchangeRate: null,
    now: new Date(2026, 11, 31),
  });
  expect(result.daily).toBe(0);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/safeToSpend.test.js -v`
Expected: FAIL because `utils/safeToSpend.js` does not exist

- [ ] **Step 3: Implement math and Analytics card**

Month spend uses EGP conversion and skips null USD amounts. Remaining pool = sum of limits − budgeted spend − unbudgeted expense spend. Days left includes today. Clamp daily at 0. `spentToday` is today’s expense total in EGP.

Show `SafeToSpendCard` on Analytics under the health score when `visible` is true.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/safeToSpend.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/safeToSpend.js components/ExpensesOutput/SafeToSpendCard.js screens/Analytics.js locales/en.json locales/ar.json __tests__/safeToSpend.test.js
git commit -m "feat: show daily safe-to-spend on Analytics"
```

---

### Task 12: Arabic default category names

**Files:**
- Create: `utils/categoryLabel.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Modify: every UI that shows `cat.name` for a category object
- Test: `__tests__/categoryLabel.test.js`

**Interfaces:**
- Consumes: `t`
- Produces: `categoryLabel(category, t): string`
- Default keys: `food`, `transport`, `shopping`, `bills`, `entertainment`, `health`, `education`, `other`

- [ ] **Step 1: Write the failing test**

```js
const { categoryLabel } = require("../utils/categoryLabel");

const t = (key) => ({
  "categories.defaults.food": "أكل وشرب",
  "categories.defaults.transport": "مواصلات",
}[key] || key);

test("default food uses the translation", () => {
  expect(categoryLabel({ name: "Food & Dining", is_default: 1 }, t)).toBe("أكل وشرب");
});

test("custom category keeps the user name", () => {
  expect(categoryLabel({ name: "Gym", is_default: 0 }, t)).toBe("Gym");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/categoryLabel.test.js -v`
Expected: FAIL because `utils/categoryLabel.js` does not exist

- [ ] **Step 3: Implement labels and use them in UI**

Map default English SQLite names to keys. Keep SQLite names unchanged.

Use `categoryLabel` wherever a category name is shown: `ExpenseItem`, `ExpenseForm`, `AllExpenses`, `BudgetDashboard`, `RecurringTransactions`, `InsightsCard`, `TrendChart`, `CategoryChart`, `TemplateStrip`, `ManageCategories`, `ManageTransaction` alert text.

Add EN defaults equal to current English names, and AR translations.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/categoryLabel.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/categoryLabel.js locales/en.json locales/ar.json components screens __tests__/categoryLabel.test.js
git commit -m "feat: show default category names in the app language"
```

---

### Task 13: Bill due pushes and Mark Paid silence

**Files:**
- Create: `utils/bills.js`
- Modify: `utils/database.js`
- Modify: `screens/BillReminders.js`
- Modify: `App.js`
- Modify: `store/app-context.js` if bill objects need the new field
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Test: `__tests__/bills.test.js`

**Interfaces:**
- Consumes: `getLocalDateString`
- Produces:
  - DB column `bill_reminders.last_paid_month TEXT`
  - `markBillPaidMonth(id, yyyyMm): Promise<void>`
  - `shouldNotifyBill(bill, now): boolean`
  - `billsToNotify(bills, now, lastNotifiedMap): bills[]`
  - AsyncStorage key `spendwise.billNotified.YYYY-MM-DD` storing bill ids already pushed today

- [ ] **Step 1: Write the failing test**

```js
const { shouldNotifyBill } = require("../utils/bills");

test("due today notifies when unpaid", () => {
  expect(shouldNotifyBill(
    { due_day: 20, is_active: 1, last_paid_month: null },
    new Date(2026, 11, 20),
  )).toBe(true);
});

test("due tomorrow notifies when unpaid", () => {
  expect(shouldNotifyBill(
    { due_day: 21, is_active: 1, last_paid_month: null },
    new Date(2026, 11, 20),
  )).toBe(true);
});

test("Mark Paid silences the bill for the rest of the month", () => {
  expect(shouldNotifyBill(
    { due_day: 20, is_active: 1, last_paid_month: "2026-12" },
    new Date(2026, 11, 20),
  )).toBe(false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/bills.test.js -v`
Expected: FAIL because `utils/bills.js` does not exist

- [ ] **Step 3: Migrate bills, mark paid, and notify on app open**

Add `ALTER TABLE bill_reminders ADD COLUMN last_paid_month TEXT` in `initDB` with the existing try/catch migration style.

`shouldNotifyBill`: false if inactive or `last_paid_month` equals current `YYYY-MM`; true if `due_day` is today or tomorrow, including month wrap for tomorrow.

On Mark Paid, save the expense with `getLocalDateString(now)` and set `last_paid_month`.

On app open after DB load, send one local notification per unpaid bill due today or tomorrow, once per bill per local day.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/bills.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/bills.js utils/database.js screens/BillReminders.js App.js store/app-context.js locales/en.json locales/ar.json __tests__/bills.test.js
git commit -m "feat: notify upcoming bills and silence paid ones"
```

---

### Task 14: Ask SpendWise chat

**Files:**
- Create: `utils/aiChat.js`
- Create: `screens/AskSpendWise.js`
- Modify: `App.js`
- Modify: `screens/Analytics.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Test: `__tests__/aiChat.test.js`

**Interfaces:**
- Consumes: `generateGeminiText`, `getAiCoachSettings`, `sumTxInEgp`, `getLocalDateString`
- Produces:
  - `CHAT_DAILY_CAP = 30`
  - `chatCountKey(dateStr): string` → `spendwise.aiChatCount.YYYY-MM-DD`
  - `canSendChat(count): boolean`
  - `buildMonthSnapshot(...)`: compact month totals, top categories, budget remainders
  - Stack route `AskSpendWise`

- [ ] **Step 1: Write the failing test**

```js
const { canSendChat, chatCountKey, CHAT_DAILY_CAP } = require("../utils/aiChat");

test("chat cap is 30 per local day", () => {
  expect(CHAT_DAILY_CAP).toBe(30);
  expect(canSendChat(29)).toBe(true);
  expect(canSendChat(30)).toBe(false);
  expect(chatCountKey("2026-12-20")).toBe("spendwise.aiChatCount.2026-12-20");
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/aiChat.test.js -v`
Expected: FAIL because `utils/aiChat.js` does not exist

- [ ] **Step 3: Implement chat helpers and screen**

`AskSpendWise` keeps messages in component state only. Suggested prompts: where money went, what’s left this month, roast me. Answers use the app language. If there is no key, show a Settings hint. If the daily count is already 30, show the limit message and do not call Gemini. Increment the counter only after a successful send.

Register the screen and add an Analytics entry.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/aiChat.test.js -v`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/aiChat.js screens/AskSpendWise.js App.js screens/Analytics.js locales/en.json locales/ar.json __tests__/aiChat.test.js
git commit -m "feat: add Ask SpendWise chat with a daily free-tier cap"
```

---

### Task 15: Full helper suite and secret scan

**Files:**
- Test: all `__tests__/*.test.js`

**Interfaces:**
- Consumes: every helper from Tasks 1–14
- Produces: green `npm test` and confirmation that no Gemini key string is in the repo

- [ ] **Step 1: Run the full suite**

Run: `npm test`
Expected: PASS

- [ ] **Step 2: Scan for leaked keys**

Run a search for `AQ.` and `AIza` in the repo, excluding `node_modules`. Expected: no API key material. Placeholder strings in tests such as `test-key` are allowed.

- [ ] **Step 3: Commit only if the scan or tests required a fix**

If a fix was needed, commit it with `fix: keep Gemini keys out of the repo`. If nothing changed, skip the commit.

---

## Out of this plan

Phase 5 voice add and Android SMS import wait for a later plan. SMS needs a privacy review before any build.
