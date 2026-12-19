const {
  amountInEgp,
  txAmountInEgp,
  sumTxInEgp,
  spendTotalsSkippedUsd,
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
