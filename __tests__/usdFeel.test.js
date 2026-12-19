const {
  egpToUsd,
  usdEquivalentLabel,
  buildUsdMonthSummary,
  findUsdEgpAccounts,
  transferDescription,
  canSaveUsdToEgpTransfer,
  compareMidMonth,
  shouldSendMidMonthAlert,
  midMonthAlertMonthKey,
  usdToEgpReceived,
} = require("../utils/usdFeel");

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

test("missing rate hides the month card USD equivalent of EGP spend", () => {
  const summary = buildUsdMonthSummary({
    transactions: [
      { type: "income", amount: 200, account_id: 1, date: new Date(2026, 11, 2) },
      { type: "transfer", amount: 50, account_id: 1, transfer_to_account_id: 2, date: new Date(2026, 11, 3) },
      { type: "expense", amount: 500, account_id: 2, date: new Date(2026, 11, 4) },
    ],
    accounts: [
      { id: 1, currency: "USD" },
      { id: 2, currency: "EGP" },
    ],
    exchangeRate: null,
    walletLinkedTxIds: new Set(),
    now: new Date(2026, 11, 20),
  });

  expect(summary.usdIncome).toBe(200);
  expect(summary.usdConverted).toBe(50);
  expect(summary.egpSpent).toBe(500);
  expect(summary.usdSpent).toBeNull();
});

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
  expect(canSaveUsdToEgpTransfer({ accounts: [{ id: 1, currency: "USD" }], exchangeRate: 50 })).toBe(false);
});

test("wallet-linked EGP expenses stay out of the month summary", () => {
  const summary = buildUsdMonthSummary({
    transactions: [
      { id: 9, type: "expense", amount: 500, account_id: 2, date: new Date(2026, 11, 4) },
      { id: 10, type: "expense", amount: 200, account_id: 2, date: new Date(2026, 11, 5) },
    ],
    accounts: [
      { id: 1, currency: "USD" },
      { id: 2, currency: "EGP" },
    ],
    exchangeRate: 50,
    walletLinkedTxIds: new Set([9]),
    now: new Date(2026, 11, 20),
  });
  expect(summary.egpSpent).toBe(200);
  expect(summary.usdSpent).toBe(4);
});

test("day 14 never sends", () => {
  expect(
    shouldSendMidMonthAlert({
      now: new Date(2026, 11, 14),
      lastNotifiedMonth: null,
      comparison: { shouldAlert: true },
    })
  ).toBe(false);
});

test("day 15 can send when this month is ahead", () => {
  expect(
    shouldSendMidMonthAlert({
      now: new Date(2026, 11, 15),
      lastNotifiedMonth: null,
      comparison: { shouldAlert: true },
    })
  ).toBe(true);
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

test("50 USD at rate 50 credits 2500 EGP", () => {
  expect(usdToEgpReceived(50, 50)).toBe(2500);
  expect(usdToEgpReceived(50, null)).toBeNull();
  expect(usdToEgpReceived(0, 50)).toBeNull();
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


