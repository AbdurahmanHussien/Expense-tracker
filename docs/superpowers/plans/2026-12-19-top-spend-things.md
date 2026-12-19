# SpendWise Top Spend Things Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show the owner’s top spend things on Analytics and in Ask SpendWise by grouping expense descriptions with Gemini and adding the money on the phone.

**Architecture:** Pure helpers collect unique descriptions, parse Gemini groups, fall back to identical text, and rank EGP totals. A small resolver reads the Gemini key, reuses an AsyncStorage cache, and calls the existing Gemini client. Analytics and Ask SpendWise both use that resolver. Gemini never returns amounts.

**Tech Stack:** React Native 0.81, Expo SDK 54, AsyncStorage, i18next, Jest, existing Gemini REST client.

**Spec:** `docs/superpowers/specs/2026-12-19-top-spend-things-design.md`

## Global Constraints

- App: React Native 0.81, Expo SDK 54, SQLite, i18next EN/AR with RTL.
- AI: existing Gemini client, `gemini-3.5-flash-lite`, owner key on device, 8 second timeout.
- Free-tier Gemini content may be used by Google. Grouping sends unique expense descriptions only.
- Dates use the local calendar day. Amounts convert to EGP; missing USD rate skips that amount.
- Wallet-linked expenses stay out of Analytics totals, same as today.
- All user-facing strings go through `t()`.
- Existing AI coach privacy note still applies; grouping is another short summary sent to Google.
- No new Gemini key flow, model, or paid plan.
- No labeling of each expense at save time.
- No asking Gemini to compute the ranking amounts.
- Do not merge a general note with a named place (`اكل` stays separate from `طلبات من عرفة`).
- Do not send photos, notes, account names, or full transaction rows for grouping.
- Do not call Gemini on every Analytics visit when the description set has not changed.
- Grouping calls do not count against the 30 daily chat messages.
- Top list size: 5.
- Chat snapshot stays this month.

## File Structure

- Create: `utils/spendThings.js` — unique descriptions, identical fallback, prompt, JSON parse, ranking.
- Create: `utils/spendThingsStore.js` — cache key, AsyncStorage read/write, resolve groups with Gemini or fallback.
- Create: `components/ExpensesOutput/TopThingsCard.js` — Analytics ranking card.
- Create: `__tests__/spendThings.test.js`
- Create: `__tests__/spendThingsStore.test.js`
- Modify: `screens/Analytics.js` — load groups for the selected period and render the card.
- Modify: `screens/AskSpendWise.js` — add `topThings` to the month snapshot and a suggested prompt.
- Modify: `utils/aiChat.js` — accept `topThings` on the snapshot.
- Modify: `locales/en.json`, `locales/ar.json` — card title, chat prompt, privacy note.
- Modify: `__tests__/aiChat.test.js` — snapshot includes `topThings`.

## Review Focus

- Extra spaces around `عرفة` and `طلبات من عرفة` must still be able to group; pin in Task 1.
- Gemini wrapping JSON in markdown fences must still parse; pin in Task 2.
- A description listed in two Gemini groups must fall back to identical descriptions; pin in Task 2.
- A 10 USD expense with no exchange rate must not add 10 to a thing total; pin in Task 1.
- A cache saved for last month’s descriptions must not be reused for a different description set; pin in Task 3.

---

### Task 1: Identical fallback and local ranking

**Files:**
- Create: `utils/spendThings.js`
- Test: `__tests__/spendThings.test.js`

**Interfaces:**
- Consumes: `txAmountInEgp(tx, accounts, rate)` from `utils/money.js`
- Produces:
  - `TOP_THINGS_LIMIT = 5`
  - `normalizeDescription(value) -> string`
  - `uniqueDescriptions(transactions) -> string[]` sorted unique trimmed descriptions from `type === "expense"` rows
  - `identicalThingGroups(descriptions) -> { name: string, descriptions: string[] }[]`
  - `rankSpendThings({ transactions, groups, accounts, exchangeRate, limit }) -> { name: string, amount: number }[]`

- [ ] **Step 1: Write the failing test**

```javascript
const {
  TOP_THINGS_LIMIT,
  uniqueDescriptions,
  identicalThingGroups,
  rankSpendThings,
} = require("../utils/spendThings");

const accounts = [{ id: 1, currency: "EGP" }, { id: 2, currency: "USD" }];

test("top things limit is 5", () => {
  expect(TOP_THINGS_LIMIT).toBe(5);
});

test("unique descriptions trim, drop blanks, and sort", () => {
  expect(
    uniqueDescriptions([
      { type: "expense", description: "  عرفة  " },
      { type: "income", description: "salary" },
      { type: "expense", description: "اكل" },
      { type: "expense", description: "عرفة" },
      { type: "expense", description: "   " },
    ])
  ).toEqual(["اكل", "عرفة"]);
});

test("identical fallback keeps credit, Vodafone Red, هدية, and لبس separate", () => {
  expect(
    identicalThingGroups(["credit", "Vodafone Red", "هدية", "لبس", "credit"])
  ).toEqual([
    { name: "Vodafone Red", descriptions: ["Vodafone Red"] },
    { name: "credit", descriptions: ["credit"] },
    { name: "لبس", descriptions: ["لبس"] },
    { name: "هدية", descriptions: ["هدية"] },
  ]);
});

test("grouped Arafa notes add locally and اكل stays separate", () => {
  const ranked = rankSpendThings({
    transactions: [
      { type: "expense", description: "عرفة", amount: 50, account_id: 1 },
      { type: "expense", description: "طلبات من عرفة", amount: 70, account_id: 1 },
      { type: "expense", description: "اكل", amount: 40, account_id: 1 },
    ],
    groups: [
      { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
      { name: "اكل", descriptions: ["اكل"] },
    ],
    accounts,
    exchangeRate: null,
    limit: 5,
  });

  expect(ranked).toEqual([
    { name: "عرفة", amount: 120 },
    { name: "اكل", amount: 40 },
  ]);
});

test("USD without a rate is skipped", () => {
  const ranked = rankSpendThings({
    transactions: [
      { type: "expense", description: "credit", amount: 10, account_id: 2 },
      { type: "expense", description: "credit", amount: 20, account_id: 1 },
    ],
    groups: [{ name: "credit", descriptions: ["credit"] }],
    accounts,
    exchangeRate: null,
    limit: 5,
  });

  expect(ranked).toEqual([{ name: "credit", amount: 20 }]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/spendThings.test.js --no-coverage`
Expected: FAIL with cannot find module `../utils/spendThings`

- [ ] **Step 3: Implement the helpers in `utils/spendThings.js`**

`normalizeDescription` trims and stringifies. `uniqueDescriptions` uses expense rows only. `identicalThingGroups` makes one group per unique description, `name` equal to that description, sorted by name. `rankSpendThings` maps each expense description through the groups, skips non-expenses and `txAmountInEgp == null`, sums EGP, sorts by amount desc then name, and slices to `limit` (default `TOP_THINGS_LIMIT`). Descriptions that match no group use the trimmed description as their own name.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/spendThings.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/spendThings.js __tests__/spendThings.test.js
git commit -m "feat: rank spend things from local expense totals"
```

---

### Task 2: Gemini prompt and group parse

**Files:**
- Modify: `utils/spendThings.js`
- Modify: `__tests__/spendThings.test.js`

**Interfaces:**
- Consumes: `uniqueDescriptions`, `identicalThingGroups`, `normalizeDescription`
- Produces:
  - `buildThingGroupPrompt(descriptions) -> string`
  - `parseThingGroups(text, descriptions) -> { name: string, descriptions: string[] }[] | null`

- [ ] **Step 1: Write the failing test**

```javascript
const { buildThingGroupPrompt, parseThingGroups } = require("../utils/spendThings");

test("prompt sends descriptions only and states the grouping rules", () => {
  const prompt = buildThingGroupPrompt(["عرفة", "طلبات من عرفة", "اكل"]);
  expect(prompt).toContain("عرفة");
  expect(prompt).toContain("طلبات من عرفة");
  expect(prompt).toContain("اكل");
  expect(prompt).toMatch(/same place or item/i);
  expect(prompt).toMatch(/general note/i);
  expect(prompt).not.toMatch(/amount/i);
});

test("parses fenced JSON and keeps Arafa together", () => {
  const text = "```json\n" + JSON.stringify({
    groups: [
      { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
      { name: "اكل", descriptions: ["اكل"] },
    ],
  }) + "\n```";

  expect(parseThingGroups(text, ["اكل", "عرفة", "طلبات من عرفة"])).toEqual([
    { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
    { name: "اكل", descriptions: ["اكل"] },
  ]);
});

test("returns null when a description is missing or duplicated across groups", () => {
  expect(
    parseThingGroups(
      JSON.stringify({
        groups: [{ name: "عرفة", descriptions: ["عرفة"] }],
      }),
      ["عرفة", "اكل"]
    )
  ).toBeNull();

  expect(
    parseThingGroups(
      JSON.stringify({
        groups: [
          { name: "عرفة", descriptions: ["عرفة", "اكل"] },
          { name: "اكل", descriptions: ["اكل"] },
        ],
      }),
      ["عرفة", "اكل"]
    )
  ).toBeNull();
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/spendThings.test.js --no-coverage`
Expected: FAIL with `buildThingGroupPrompt` / `parseThingGroups` not defined

- [ ] **Step 3: Implement prompt and parse in `utils/spendThings.js`**

Prompt asks for JSON only: `{ "groups": [ { "name": string, "descriptions": string[] } ] }`. Include the sent description list. Rules: same place or item with different wording is one group; a general note stays separate from a named place; do not invent descriptions; every sent description appears in exactly one group; display names stay in the owner’s wording.

`parseThingGroups` strips optional markdown fences, parses JSON, trims names and descriptions, and returns `null` unless every input description appears exactly once and no extra description appears. Empty name falls back to the first description in that group.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/spendThings.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/spendThings.js __tests__/spendThings.test.js
git commit -m "feat: parse Gemini spend-thing groups"
```

---

### Task 3: Cache and Gemini resolve

**Files:**
- Create: `utils/spendThingsStore.js`
- Test: `__tests__/spendThingsStore.test.js`

**Interfaces:**
- Consumes: `uniqueDescriptions`, `identicalThingGroups`, `buildThingGroupPrompt`, `parseThingGroups` from Task 1–2; `generateGeminiText({ apiKey, prompt, fetchImpl, timeoutMs })` from `utils/gemini.js`
- Produces:
  - `thingGroupsCacheKey(descriptions) -> string`  
    `spendwise.thingGroups.` + sorted unique descriptions joined by `\u0001`
  - `resolveThingGroups({ transactions, apiKey, generateGeminiText, storage }) -> Promise<{ groups, source: "cache" | "gemini" | "fallback" }>`

`storage` defaults to AsyncStorage and must support `getItem` / `setItem`.

- [ ] **Step 1: Write the failing test**

```javascript
const { resolveThingGroups, thingGroupsCacheKey } = require("../utils/spendThingsStore");

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: async (key) => (key in data ? data[key] : null),
    setItem: async (key, value) => {
      data[key] = value;
    },
  };
}

const txs = [
  { type: "expense", description: "عرفة" },
  { type: "expense", description: "طلبات من عرفة" },
];

test("cache key changes when the description set changes", () => {
  expect(thingGroupsCacheKey(["عرفة", "اكل"])).not.toBe(
    thingGroupsCacheKey(["عرفة"])
  );
});

test("reuses cache and does not call Gemini", async () => {
  const groups = [
    { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
  ];
  const storage = memoryStorage({
    [thingGroupsCacheKey(["عرفة", "طلبات من عرفة"])]: JSON.stringify(groups),
  });
  const generateGeminiText = jest.fn();

  const result = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage,
  });

  expect(result).toEqual({ groups, source: "cache" });
  expect(generateGeminiText).not.toHaveBeenCalled();
});

test("falls back to identical descriptions when Gemini fails and keeps a good cache", async () => {
  const cached = [{ name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] }];
  const key = thingGroupsCacheKey(["عرفة", "طلبات من عرفة"]);
  const storage = memoryStorage({ [key]: JSON.stringify(cached) });
  const generateGeminiText = jest.fn(async () => ({ ok: false, reason: "quota" }));

  const missStorage = memoryStorage();
  const failed = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage: missStorage,
  });
  expect(failed.source).toBe("fallback");
  expect(failed.groups).toEqual([
    { name: "طلبات من عرفة", descriptions: ["طلبات من عرفة"] },
    { name: "عرفة", descriptions: ["عرفة"] },
  ]);

  const kept = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage,
  });
  expect(kept).toEqual({ groups: cached, source: "cache" });
});

test("saves Gemini groups on success", async () => {
  const storage = memoryStorage();
  const groups = [{ name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] }];
  const generateGeminiText = jest.fn(async () => ({
    ok: true,
    text: JSON.stringify({ groups }),
  }));

  const result = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage,
  });

  expect(result).toEqual({ groups, source: "gemini" });
  expect(JSON.parse(storage.data[thingGroupsCacheKey(["عرفة", "طلبات من عرفة"])])).toEqual(groups);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/spendThingsStore.test.js --no-coverage`
Expected: FAIL with cannot find module `../utils/spendThingsStore`

- [ ] **Step 3: Implement `utils/spendThingsStore.js`**

Read cache first. If cache JSON parses to a valid group list for the current unique descriptions, return it. Otherwise, if `apiKey` is missing, return identical fallback without calling Gemini. Otherwise call `generateGeminiText` with `buildThingGroupPrompt`. On success and valid parse, save cache and return Gemini groups. On any failure, return identical fallback and do not write cache.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/spendThingsStore.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add utils/spendThingsStore.js __tests__/spendThingsStore.test.js
git commit -m "feat: cache Gemini spend-thing groups"
```

---

### Task 4: Analytics card

**Files:**
- Create: `components/ExpensesOutput/TopThingsCard.js`
- Modify: `screens/Analytics.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`

**Interfaces:**
- Consumes: `resolveThingGroups`, `rankSpendThings`, `TOP_THINGS_LIMIT`; `getAiCoachSettings()` from `utils/roast.js`; `generateGeminiText` from `utils/gemini.js`; Analytics `filtered` expenses already exclude wallet-linked rows
- Produces: Analytics card showing up to 5 `{ name, amount }` rows for the selected period

- [ ] **Step 1: Add strings**

`locales/en.json`:
- `topThings.title`: `Top things`
- `aiCoach.privacyNote`: `A short spending summary and expense descriptions are sent to Google. Free-tier content may be used to improve Google products.`

`locales/ar.json`:
- `topThings.title`: `أكتر حاجات صرفت عليها`
- `aiCoach.privacyNote`: `ملخص قصير للمصروفات وأوصاف المصروفات بيتبعتوا لجوجل. محتوى الباقة المجانية ممكن يتستخدم لتحسين منتجات جوجل.`

- [ ] **Step 2: Create `TopThingsCard`**

Props: `items`, `currencySymbol`, `shownAmount`. Hide when `items` is empty. Match InsightsCard surface, radius, and title style. Each row: rank, name, amount with currency. Use `t("topThings.title")`. Amounts passed in are already in display currency.

- [ ] **Step 3: Wire Analytics**

After InsightsCard and before the category chart, resolve groups for `filtered` expenses. Use `getAiCoachSettings()` for the key. Rank with `rankSpendThings`. Convert each EGP amount with the existing `shown()` helper. Reload when `filtered`, `exchangeRate`, or the Gemini key path changes. Do not increment the chat counter. If grouping falls back to identical descriptions, still show the card with those raw names. Hide the card when the period has no ranked expenses.

- [ ] **Step 4: Run helper tests**

Run: `npx jest __tests__/spendThings.test.js __tests__/spendThingsStore.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add components/ExpensesOutput/TopThingsCard.js screens/Analytics.js locales/en.json locales/ar.json
git commit -m "feat: show top spend things on Analytics"
```

---

### Task 5: Ask SpendWise top things

**Files:**
- Modify: `utils/aiChat.js`
- Modify: `screens/AskSpendWise.js`
- Modify: `locales/en.json`
- Modify: `locales/ar.json`
- Modify: `__tests__/aiChat.test.js`

**Interfaces:**
- Consumes: `resolveThingGroups`, `rankSpendThings`; `buildMonthSnapshot(...)` currently returns `{ month, income, expenses, skippedUsd, topCategories, budgets }`
- Produces: `buildMonthSnapshot({ ..., topThings })` includes `topThings: { name, amount }[]` defaulting to `[]`

- [ ] **Step 1: Write the failing test**

Add to `__tests__/aiChat.test.js`:

```javascript
test("month snapshot includes top things", () => {
  const snapshot = buildMonthSnapshot({
    transactions: [],
    categories: [],
    budgets: [],
    accounts: [],
    exchangeRate: null,
    now: new Date(2026, 11, 20),
    t,
    topThings: [{ name: "عرفة", amount: 120 }],
  });

  expect(snapshot.topThings).toEqual([{ name: "عرفة", amount: 120 }]);
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx jest __tests__/aiChat.test.js --no-coverage`
Expected: FAIL because `snapshot.topThings` is undefined

- [ ] **Step 3: Pass `topThings` through `buildMonthSnapshot`**

Default `topThings` to `[]`. Do not compute grouping inside `aiChat.js`.

- [ ] **Step 4: Run test to verify it passes**

Run: `npx jest __tests__/aiChat.test.js --no-coverage`
Expected: PASS

- [ ] **Step 5: Wire Ask SpendWise**

Before `buildMonthSnapshot`, take this month’s expenses, exclude `walletLinkedTxIds`, resolve groups, and rank. Pass `topThings` into the snapshot. Add suggested prompt key `askSpendWise.promptThing`.

`locales/en.json`: `askSpendWise.promptThing`: `What did I spend the most on?`  
`locales/ar.json`: `askSpendWise.promptThing`: `صرفت أكتر على إيه؟`

Chat still requires a key. Grouping for chat may call Gemini; it must not increment the chat counter.

- [ ] **Step 6: Run the related tests**

Run: `npx jest __tests__/aiChat.test.js __tests__/spendThings.test.js __tests__/spendThingsStore.test.js --no-coverage`
Expected: PASS

- [ ] **Step 7: Commit**

```bash
git add utils/aiChat.js screens/AskSpendWise.js locales/en.json locales/ar.json __tests__/aiChat.test.js
git commit -m "feat: let Ask SpendWise answer top spend things"
```

---

## Self-review notes

- Spec ranking, grouping, cache, chat, fallback, privacy, and the extra notes `credit` / `Vodafone Red` / `هدية` / `لبس` are covered by Tasks 1–5.
- Amounts stay on the phone in Tasks 1 and 4–5.
- Review Focus items are pinned in Tasks 1–3.
