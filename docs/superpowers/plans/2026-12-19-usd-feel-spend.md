# SpendWise USD Feel and One-Way Transfer Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make USD→EGP transfer automatic, show dollar equivalents beside EGP spend, add a this-month USD card, and send one mid-month alert when conversion or spending is ahead of last month.

**Architecture:** Pure helpers own transfer defaults, EGP→USD display math, month totals, and the mid-month comparison. Screens and App.js call those helpers. Expenses stay stored in the account currency. USD figures always use the current rate.

**Tech Stack:** React Native 0.81, Expo SDK 54, AsyncStorage, i18next, Jest, existing exchange-rate helpers.

**Spec:** `docs/superpowers/specs/2026-12-19-usd-feel-spend-design.md`

## Global Constraints

- App: React Native 0.81, Expo SDK 54, SQLite, i18next EN/AR with RTL.
- `transactions.description` is `NOT NULL`, so a transfer still stores a generated description.
- USD to EGP uses the existing live/cached rate. If there is no rate, hide the USD equivalent rather than inventing one.
- Dates use the local calendar day.
- Wallet-linked expenses stay out of Analytics totals, same as today.
- All user-facing strings go through `t()`.
- Mid-month means local day 15 or later.
- No change to how expenses are saved.
- No storing a frozen USD amount on each expense.
- No support in this work for more than one USD account or more than one EGP account.
- No AI for these numbers.
- Do not send the mid-month alert more than once per local month.

## File Structure

- Create: `utils/usdFeel.js` — EGP→USD display, transfer defaults, month totals, mid-month comparison, alert gate.
- Create: `components/ExpensesOutput/UsdMonthCard.js` — Analytics month card.
- Create: `__tests__/usdFeel.test.js`
- Modify: `components/ManageExpense/ExpenseForm.js` — auto USD→EGP transfer, optional description.
- Modify: `screens/ManageTransaction.js` — pass language into the form if needed for the generated description.
- Modify: `components/ExpensesOutput/ExpenseItem.js` — show `≈ $X` on EGP expenses.
- Modify: `components/ExpensesOutput/ExpensesList.js`, `components/ExpensesOutput/ExpensesOutput.js` — pass `exchangeRate`.
- Modify: `screens/Analytics.js` — render `UsdMonthCard`.
- Modify: `App.js` — run the mid-month alert after data load.
- Modify: `locales/en.json`, `locales/ar.json`

## Review Focus

- A missing exchange rate must hide `≈ $X` and the month card’s USD equivalent of EGP spend; pin in Task 1.
- Local day 14 must not send the mid-month alert; pin in Task 3.
- A second app open in the same local month must not send the alert again; pin in Task 3.
- Last month with no comparable conversion or spend must not send; pin in Task 3.
- Saving a transfer with no USD account, no EGP account, or no rate must fail; pin in Task 2.

---

### Task 1: USD display math and month totals

**Files:**
- Create: `utils/usdFeel.js`
- Test: `__tests__/usdFeel.test.js`

**Interfaces:**
- Consumes: `getLocalDateString` from `utils/date.js`
- Produces:
  - `egpToUsd(egpAmount, rate) -> number | null`
  - `usdEquivalentLabel(egpAmount, rate) -> string | null` returns like `$10.00` or `null`
  - `buildUsdMonthSummary({ transactions, accounts, exchangeRate, walletLinkedTxIds, now }) -> { usdIncome, usdConverted, egpSpent, usdSpent }`

- [ ] **Step 1: Write the failing test**

```javascript
const { egpToUsd, usdEquivalentLabel, buildUsdMonthSummary } = require("../utils/usdFeel");

test("500 EGP at rate 50 is about 10 USD", () => {
  expect(egpToUsd(500, 50)).toBe(10);
  expect(usdEquivalentLabel(500, 50)).toBe("$10.00");
});

test("missing rate hides the USD equivalent", () => {
  expect(egpToUsd(500, null)).toBeNull();
  expect(usdEquivalentLabel(500, null)).toBeNull();
});

test("month summary counts USD income, USD to EGP conversion, and EGP spend", () => {
  const summary = buildUsdMonthSummary({
    transactions: [
      { type: "income", amount: 200, account_id: 1, date: new Date(2026, 11, 2) },
      { type: "transfer", amount: 50, account_id: 1, transfer_to_account_id: 2, date: new Date(2026, 11, 3) },
      { type: "expense", amount: 500, account_id: 2, date: new Date(2026, 11, 4) },
      { type: "expense", amount: 80, account_id: 2, date: new Date(2026, 10, 30) },
    ],
    accounts: [
      { id: 1, currency: "USD" },
      { id: 2, currency: "EGP" },
    ],
    exchangeRate: 50,
    walletLinkedTxIds: new Set(),
    now: new Date(2026, 11, 20),
  });

  expect(summary).toEqual({
    usdIncome: 200,
    usdConverted: 50,
    egpSpent: 500,
    usdSpent: 10,
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: FAIL with cannot find module `../utils/usdFeel`

- [ ] **Step 3: Implement the helpers in `utils/usdFeel.js`**

`egpToUsd` returns `null` when `rate` is missing or not a positive number. `usdEquivalentLabel` returns `null` in that case, otherwise `` `$${usd.toFixed(2)}` ``. `buildUsdMonthSummary` uses the local month of `now`. USD income is income on USD accounts. Converted USD is transfer `amount` when from-account is USD and to-account is EGP. EGP spend is expenses on EGP accounts, excluding `walletLinkedTxIds`. `usdSpent` is `egpToUsd(egpSpent, exchangeRate)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/usdFeel.js __tests__/usdFeel.test.js
git commit -m "feat: add USD display math and month totals"
```

---

### Task 2: One-way transfer defaults

**Files:**
- Modify: `utils/usdFeel.js`
- Modify: `__tests__/usdFeel.test.js`
- Modify: `components/ManageExpense/ExpenseForm.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`

**Interfaces:**
- Consumes: none from Task 1 beyond the same file
- Produces:
  - `findUsdEgpAccounts(accounts) -> { usdAccount, egpAccount } | null`
  - `transferDescription(language) -> string` returns `USD → EGP` or `دولار → مصري`
  - `canSaveUsdToEgpTransfer({ accounts, exchangeRate }) -> boolean`

- [ ] **Step 1: Write the failing test**

```javascript
const {
  findUsdEgpAccounts,
  transferDescription,
  canSaveUsdToEgpTransfer,
} = require("../utils/usdFeel");

const accounts = [
  { id: 1, currency: "USD" },
  { id: 2, currency: "EGP" },
];

test("finds the one USD account and one EGP account", () => {
  expect(findUsdEgpAccounts(accounts)).toEqual({
    usdAccount: accounts[0],
    egpAccount: accounts[1],
  });
});

test("generated transfer description follows language", () => {
  expect(transferDescription("en")).toBe("USD → EGP");
  expect(transferDescription("ar")).toBe("دولار → مصري");
});

test("transfer save needs both accounts and a rate", () => {
  expect(canSaveUsdToEgpTransfer({ accounts, exchangeRate: 50 })).toBe(true);
  expect(canSaveUsdToEgpTransfer({ accounts: [{ id: 2, currency: "EGP" }], exchangeRate: 50 })).toBe(false);
  expect(canSaveUsdToEgpTransfer({ accounts, exchangeRate: null })).toBe(false);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: FAIL with `findUsdEgpAccounts` not defined

- [ ] **Step 3: Implement the transfer helpers in `utils/usdFeel.js`**

`findUsdEgpAccounts` returns `null` unless there is exactly one USD account and one EGP account.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Wire the transfer form**

On a new transfer, set from = USD account id and to = EGP account id. Hide the from/to pickers. Hide the required description field. On submit, if description is empty, use `transferDescription(i18n.language)`. If `canSaveUsdToEgpTransfer` is false, do not submit and show `t("form.transferSetupError")`.

Editing an existing transfer keeps the saved accounts and description, and still shows those fields.

Add strings:
- `form.transferSetupError` EN: `Add one USD account, one EGP account, and an exchange rate to convert.`
- `form.transferSetupError` AR: `ضيف حساب دولار وحساب مصري وسعر صرف عشان التحويل.`

- [ ] **Step 6: Commit**

```bash
git add utils/usdFeel.js __tests__/usdFeel.test.js components/ManageExpense/ExpenseForm.js locales/en.json locales/ar.json
git commit -m "feat: make transfer always USD to EGP"
```

---

### Task 3: Mid-month comparison and once-per-month gate

**Files:**
- Modify: `utils/usdFeel.js`
- Modify: `__tests__/usdFeel.test.js`

**Interfaces:**
- Consumes: `buildUsdMonthSummary`, `egpToUsd`
- Produces:
  - `MID_MONTH_ALERT_KEY = "spendwise.usdFeelAlertMonth"`
  - `compareMidMonth({ transactions, accounts, exchangeRate, walletLinkedTxIds, now }) -> { shouldAlert, convertedAhead, spentAhead, thisConverted, lastConverted, thisSpentUsd, lastSpentUsd }`
  - `shouldSendMidMonthAlert({ now, lastNotifiedMonth, comparison }) -> boolean`
  - `midMonthAlertMonthKey(now) -> string` local `YYYY-MM`

- [ ] **Step 1: Write the failing test**

```javascript
const {
  compareMidMonth,
  shouldSendMidMonthAlert,
  midMonthAlertMonthKey,
} = require("../utils/usdFeel");

const accounts = [
  { id: 1, currency: "USD" },
  { id: 2, currency: "EGP" },
];

test("day 14 never sends", () => {
  expect(
    shouldSendMidMonthAlert({
      now: new Date(2026, 11, 14),
      lastNotifiedMonth: null,
      comparison: { shouldAlert: true },
    })
  ).toBe(false);
});

test("same local month does not send twice", () => {
  expect(midMonthAlertMonthKey(new Date(2026, 11, 20))).toBe("2026-12");
  expect(
    shouldSendMidMonthAlert({
      now: new Date(2026, 11, 20),
      lastNotifiedMonth: "2026-12",
      comparison: { shouldAlert: true },
    })
  ).toBe(false);
});

test("no last-month data does not alert", () => {
  const comparison = compareMidMonth({
    transactions: [
      { type: "expense", amount: 500, account_id: 2, date: new Date(2026, 11, 10) },
    ],
    accounts,
    exchangeRate: 50,
    walletLinkedTxIds: new Set(),
    now: new Date(2026, 11, 20),
  });
  expect(comparison.shouldAlert).toBe(false);
});

test("this month ahead of last month by the same day alerts", () => {
  const comparison = compareMidMonth({
    transactions: [
      { type: "transfer", amount: 40, account_id: 1, transfer_to_account_id: 2, date: new Date(2026, 10, 5) },
      { type: "expense", amount: 400, account_id: 2, date: new Date(2026, 10, 6) },
      { type: "transfer", amount: 80, account_id: 1, transfer_to_account_id: 2, date: new Date(2026, 11, 5) },
      { type: "expense", amount: 900, account_id: 2, date: new Date(2026, 11, 6) },
    ],
    accounts,
    exchangeRate: 50,
    walletLinkedTxIds: new Set(),
    now: new Date(2026, 11, 20),
  });
  expect(comparison.convertedAhead).toBe(true);
  expect(comparison.spentAhead).toBe(true);
  expect(comparison.shouldAlert).toBe(true);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: FAIL with `compareMidMonth` not defined

- [ ] **Step 3: Implement comparison and gate in `utils/usdFeel.js`**

Compare this month and last month using only transactions on or before the same local day-of-month as `now`. Last month with converted `0` and EGP spend `0` counts as no comparable data. `shouldAlert` is true when last month has data and either converted USD or spent USD is higher this month. `shouldSendMidMonthAlert` requires local day `>= 15`, `comparison.shouldAlert`, and `lastNotifiedMonth !== midMonthAlertMonthKey(now)`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/usdFeel.js __tests__/usdFeel.test.js
git commit -m "feat: detect mid-month USD conversion and spend pace"
```

---

### Task 4: USD beside EGP expenses and month card

**Files:**
- Modify: `components/ExpensesOutput/ExpenseItem.js`
- Modify: `components/ExpensesOutput/ExpensesList.js`
- Modify: `components/ExpensesOutput/ExpensesOutput.js`
- Create: `components/ExpensesOutput/UsdMonthCard.js`
- Modify: `screens/Analytics.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`

**Interfaces:**
- Consumes: `usdEquivalentLabel`, `buildUsdMonthSummary`
- Produces: expense rows and Analytics card showing the spec figures

- [ ] **Step 1: Add strings**

EN:
- `usdFeel.approx`: `≈ {{amount}}`
- `usdFeel.monthTitle`: `This month in dollars`
- `usdFeel.usdIncome`: `Received {{amount}}`
- `usdFeel.usdConverted`: `Converted {{amount}}`
- `usdFeel.egpSpent`: `Spent {{amount}} EGP`
- `usdFeel.usdSpent`: `Spent ≈ {{amount}}`

AR:
- `usdFeel.approx`: `≈ {{amount}}`
- `usdFeel.monthTitle`: `الشهر ده بالدولار`
- `usdFeel.usdIncome`: `قبضت {{amount}}`
- `usdFeel.usdConverted`: `حوّلت {{amount}}`
- `usdFeel.egpSpent`: `صرفت {{amount}} جنيه`
- `usdFeel.usdSpent`: `يعني ≈ {{amount}}`

- [ ] **Step 2: Show USD on EGP expense rows**

`ExpenseItem` reads `exchangeRate` from `AppContext`. If `type === "expense"` and the account currency is EGP, and `usdEquivalentLabel(amount, exchangeRate)` is not null, show that label under the EGP amount. USD expenses stay USD only.

- [ ] **Step 3: Add `UsdMonthCard` on Analytics**

Place it under the period selector. Use `buildUsdMonthSummary` for the current local month, not the 7-day / 2-week chips. Hide `usdSpent` when the rate is missing. Match existing Analytics card styling.

- [ ] **Step 4: Run helper tests**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/ExpensesOutput/ExpenseItem.js components/ExpensesOutput/ExpensesList.js components/ExpensesOutput/ExpensesOutput.js components/ExpensesOutput/UsdMonthCard.js screens/Analytics.js locales/en.json locales/ar.json
git commit -m "feat: show dollar equivalents and this month USD card"
```

---

### Task 5: Mid-month notification on app open

**Files:**
- Modify: `App.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`

**Interfaces:**
- Consumes: `compareMidMonth`, `shouldSendMidMonthAlert`, `midMonthAlertMonthKey`, `MID_MONTH_ALERT_KEY`; `notifySpendAlert({ title, body })` from `utils/notifications.js`
- Produces: one local notification on app open when the gate passes

- [ ] **Step 1: Add notification strings**

EN title: `This month is ahead of last month`
EN body converted: `You converted {{amount}} so far, more than last month.`
EN body spent: `You spent about {{amount}} so far, more than last month.`
EN body both: `You converted {{converted}} and spent about {{spent}}, both more than last month.`

AR title: `الشهر ده أعلى من اللي فات`
AR body converted: `حوّلت {{amount}} لحد دلوقتي، أكتر من الشهر اللي فات.`
AR body spent: `صرفت حوالي {{amount}} لحد دلوقتي، أكتر من الشهر اللي فات.`
AR body both: `حوّلت {{converted}} وصرفت حوالي {{spent}}، والاتنين أكتر من الشهر اللي فات.`

- [ ] **Step 2: Run the alert after load in `App.js`**

After transactions and accounts are loaded, read `MID_MONTH_ALERT_KEY`. Build `compareMidMonth` with the current rate. If `shouldSendMidMonthAlert` is true, send `notifySpendAlert` with the matching body, then store the current `YYYY-MM` only if the notification send returns true. Failures must not block app start.

- [ ] **Step 3: Run the related tests**

Run: `npx jest __tests__/usdFeel.test.js --no-coverage`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add App.js locales/en.json locales/ar.json
git commit -m "feat: notify when mid-month USD pace is ahead of last month"
```

---

## Self-review notes

- Spec transfer, USD labels, month card, mid-month alert, missing rate, and once-per-month gate are covered by Tasks 1–5.
- Review Focus items are pinned in Tasks 1–3.
