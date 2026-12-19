const {
  amountInEgp,
  txAmountInEgp,
  sumTxInEgp,
  spendTotalsSkippedUsd,
  resolveDisplayCurrency,
  amountFromEgp,
} = require("../utils/money");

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

test("spend totals report skipped USD when the rate is missing", () => {
  const accounts = [{ id: 1, currency: "EGP" }, { id: 2, currency: "USD" }];
  const txs = [
    { type: "expense", amount: 100, account_id: 1 },
    { type: "expense", amount: 10, account_id: 2 },
    { type: "income", amount: 50, account_id: 1 },
  ];
  expect(spendTotalsSkippedUsd(txs, accounts, null)).toBe(true);
  expect(spendTotalsSkippedUsd(txs, accounts, 50)).toBe(false);
});

test("single USD accounts display USD only when a rate exists", () => {
  const accounts = [{ id: 1, currency: "USD" }];
  expect(resolveDisplayCurrency(accounts, 50)).toBe("USD");
  expect(resolveDisplayCurrency(accounts, null)).toBe("EGP");
});

test("mixed or EGP accounts display EGP", () => {
  expect(resolveDisplayCurrency([{ currency: "EGP" }], 50)).toBe("EGP");
  expect(
    resolveDisplayCurrency([{ currency: "EGP" }, { currency: "USD" }], 50)
  ).toBe("EGP");
});

test("EGP totals convert back to USD for display", () => {
  expect(amountFromEgp(500, "USD", 50)).toBe(10);
  expect(amountFromEgp(500, "EGP", 50)).toBe(500);
  expect(amountFromEgp(500, "USD", null)).toBeNull();
});
