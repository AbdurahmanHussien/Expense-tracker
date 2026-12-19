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

test("USD without a rate is not counted as raw EGP against a low average", () => {
  const now = new Date(2026, 11, 20, 12, 0, 0);
  const accounts = [{ id: 1, currency: "USD" }];
  const history = [];
  for (let i = 1; i <= 6; i++) {
    history.push(expense(i, 2, 1, new Date(2026, 11, 10 + i)));
  }
  const todayTx = expense(99, 10, 1, now);
  const result = detectDailyAnomaly(history, todayTx, accounts, null, now);
  expect(result).toBeNull();
});
