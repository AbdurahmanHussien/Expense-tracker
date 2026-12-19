import { amountInEgp } from "./money";

function cloneBalances(accounts) {
  const m = {};
  accounts.forEach((a) => {
    m[a.id] = a.initial_balance ?? 0;
  });
  return m;
}

function applyTransaction(balances, tx) {
  if (tx.type === "income") {
    balances[tx.account_id] = (balances[tx.account_id] ?? 0) + tx.amount;
  } else if (tx.type === "expense") {
    balances[tx.account_id] = (balances[tx.account_id] ?? 0) - tx.amount;
  } else if (tx.type === "transfer") {
    const out = tx.amount;
    const recv = tx.received_amount != null ? tx.received_amount : tx.amount;
    balances[tx.account_id] = (balances[tx.account_id] ?? 0) - out;
    if (tx.transfer_to_account_id != null) {
      balances[tx.transfer_to_account_id] =
        (balances[tx.transfer_to_account_id] ?? 0) + recv;
    }
  }
}

/**
 * Total net worth (all accounts, converted to EGP) at each month-end.
 * @param {Array} accounts
 * @param {Array} transactions - with Date date
 * @param {number|null} exchangeRate
 * @param {number} monthsBack
 */
export function computeMonthlyNetWorthSeries(accounts, transactions, exchangeRate, monthsBack = 12) {
  if (!accounts?.length) {
    return [];
  }
  const sorted = [...transactions].sort((a, b) => a.date - b.date);
  const now = new Date();
  const monthEnds = [];
  for (let i = monthsBack - 1; i >= 0; i--) {
    const end = new Date(now.getFullYear(), now.getMonth() - i + 1, 0, 23, 59, 59, 999);
    monthEnds.push(end);
  }

  let balances = cloneBalances(accounts);
  let txIdx = 0;
  const points = [];

  for (const end of monthEnds) {
    while (txIdx < sorted.length && sorted[txIdx].date <= end) {
      applyTransaction(balances, sorted[txIdx]);
      txIdx++;
    }
    const totalEgp = accounts.reduce((sum, acc) => {
      const b = balances[acc.id] ?? 0;
      const converted = amountInEgp(b, acc.currency || "EGP", exchangeRate);
      return converted == null ? sum : sum + converted;
    }, 0);
    points.push({
      date: end,
      key: `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, "0")}`,
      value: totalEgp,
    });
  }

  return points;
}
