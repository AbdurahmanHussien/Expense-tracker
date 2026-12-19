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

test("spentToday is today's expense total in EGP", () => {
  const result = computeSafeToSpend({
    budgets: [{ category_id: 1, monthly_limit: 3100 }],
    transactions: [
      { type: "expense", amount: 40, account_id: 1, category_id: 1, date: new Date(2026, 11, 20, 9, 0) },
      { type: "expense", amount: 15, account_id: 1, category_id: 2, date: new Date(2026, 11, 20, 18, 0) },
      { type: "income", amount: 200, account_id: 1, category_id: 1, date: new Date(2026, 11, 20, 10, 0) },
      { type: "expense", amount: 90, account_id: 1, category_id: 1, date: new Date(2026, 11, 19) },
    ],
    accounts: [{ id: 1, currency: "EGP" }],
    exchangeRate: null,
    now: new Date(2026, 11, 20, 21, 0),
  });
  expect(result.spentToday).toBe(55);
});

test("skips USD amounts when the exchange rate is missing", () => {
  const result = computeSafeToSpend({
    budgets: [{ category_id: 1, monthly_limit: 3100 }],
    transactions: [
      { type: "expense", amount: 100, account_id: 1, category_id: 1, date: new Date(2026, 11, 2) },
      { type: "expense", amount: 10, account_id: 2, category_id: 1, date: new Date(2026, 11, 2) },
    ],
    accounts: [
      { id: 1, currency: "EGP" },
      { id: 2, currency: "USD" },
    ],
    exchangeRate: null,
    now: new Date(2026, 11, 20),
  });
  // 10 USD without a rate is skipped, so remaining is 3000 and daily is 250
  expect(result.daily).toBe(250);
});

test("counts a 00:30 local expense as today, not yesterday", () => {
  const result = computeSafeToSpend({
    budgets: [{ category_id: 1, monthly_limit: 3100 }],
    transactions: [
      { type: "expense", amount: 25, account_id: 1, category_id: 1, date: new Date(2026, 11, 20, 0, 30) },
    ],
    accounts: [{ id: 1, currency: "EGP" }],
    exchangeRate: null,
    now: new Date(2026, 11, 20, 8, 0),
  });
  expect(result.spentToday).toBe(25);
});
