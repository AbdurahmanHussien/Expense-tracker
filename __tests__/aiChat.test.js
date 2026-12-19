const { canSendChat, chatCountKey, CHAT_DAILY_CAP, buildMonthSnapshot, buildChatPrompt } = require("../utils/aiChat");

const t = (key) =>
  ({
    "categories.defaults.food": "أكل وشرب",
    "categories.defaults.transport": "مواصلات",
  }[key] || key);

test("chat cap is 30 per local day", () => {
  expect(CHAT_DAILY_CAP).toBe(30);
  expect(canSendChat(29)).toBe(true);
  expect(canSendChat(30)).toBe(false);
  expect(chatCountKey("2026-12-20")).toBe("spendwise.aiChatCount.2026-12-20");
});

test("month snapshot totals this month in EGP and skips missing-rate USD", () => {
  const snapshot = buildMonthSnapshot({
    transactions: [
      { type: "income", amount: 500, account_id: 1, category_id: 1, date: new Date(2026, 11, 2) },
      { type: "expense", amount: 80, account_id: 1, category_id: 1, date: new Date(2026, 11, 3) },
      { type: "expense", amount: 10, account_id: 2, category_id: 1, date: new Date(2026, 11, 4) },
      { type: "expense", amount: 40, account_id: 1, category_id: 1, date: new Date(2026, 10, 30) },
    ],
    categories: [{ id: 1, name: "Food & Dining", is_default: 1 }],
    budgets: [],
    accounts: [
      { id: 1, currency: "EGP" },
      { id: 2, currency: "USD" },
    ],
    exchangeRate: null,
    now: new Date(2026, 11, 20),
    t,
  });

  expect(snapshot.month).toBe("2026-12");
  expect(snapshot.income).toBe(500);
  expect(snapshot.expenses).toBe(80);
  expect(snapshot.skippedUsd).toBe(true);
});

test("top categories use translated default names", () => {
  const snapshot = buildMonthSnapshot({
    transactions: [
      { type: "expense", amount: 120, account_id: 1, category_id: 1, date: new Date(2026, 11, 5) },
      { type: "expense", amount: 40, account_id: 1, category_id: 2, date: new Date(2026, 11, 6) },
      { type: "expense", amount: 15, account_id: 1, category_id: 3, date: new Date(2026, 11, 7) },
    ],
    categories: [
      { id: 1, name: "Food & Dining", is_default: 1 },
      { id: 2, name: "Transport", is_default: 1 },
      { id: 3, name: "Gym", is_default: 0 },
    ],
    budgets: [],
    accounts: [{ id: 1, currency: "EGP" }],
    exchangeRate: null,
    now: new Date(2026, 11, 20),
    t,
  });

  expect(snapshot.topCategories[0]).toEqual({ name: "أكل وشرب", amount: 120 });
  expect(snapshot.topCategories[1]).toEqual({ name: "مواصلات", amount: 40 });
  expect(snapshot.topCategories[2]).toEqual({ name: "Gym", amount: 15 });
});

test("budget remainders convert spend to EGP", () => {
  const snapshot = buildMonthSnapshot({
    transactions: [
      { type: "expense", amount: 30, account_id: 1, category_id: 1, date: new Date(2026, 11, 8) },
      { type: "expense", amount: 2, account_id: 2, category_id: 1, date: new Date(2026, 11, 9) },
    ],
    categories: [{ id: 1, name: "Food & Dining", is_default: 1 }],
    budgets: [{ category_id: 1, monthly_limit: 100 }],
    accounts: [
      { id: 1, currency: "EGP" },
      { id: 2, currency: "USD" },
    ],
    exchangeRate: 50,
    now: new Date(2026, 11, 20),
    t,
  });

  expect(snapshot.budgets).toEqual([
    { name: "أكل وشرب", limit: 100, spent: 130, remaining: -30 },
  ]);
});

test("counts a 00:30 local expense in this month, not last month", () => {
  const snapshot = buildMonthSnapshot({
    transactions: [
      { type: "expense", amount: 25, account_id: 1, category_id: 1, date: new Date(2026, 11, 1, 0, 30) },
    ],
    categories: [{ id: 1, name: "Food & Dining", is_default: 1 }],
    budgets: [],
    accounts: [{ id: 1, currency: "EGP" }],
    exchangeRate: null,
    now: new Date(2026, 11, 1, 8, 0),
    t,
  });

  expect(snapshot.expenses).toBe(25);
});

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

test("chat prompt tells the model to use topThings for what money went to", () => {
  const prompt = buildChatPrompt({
    language: "en",
    question: "What did I spend the most on?",
    snapshot: { topThings: [{ name: "عرفة", amount: 120 }] },
  });

  expect(prompt).toMatch(/topThings/);
  expect(prompt).toMatch(/grouped spend things/i);
});
