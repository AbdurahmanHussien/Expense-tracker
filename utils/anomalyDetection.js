import { getLocalDateString } from "./date";
import { txAmountInEgp } from "./money";

/**
 * Lightweight spending anomaly detection engine.
 * Compares current spending against historical averages to identify unusual patterns.
 */

/**
 * Detects if today's spending is unusually high.
 * @param {Array} transactions - All transactions
 * @param {Object} newTransaction - The newly added transaction
 * @param {Array} accounts - Accounts used to resolve currency
 * @param {number|null} exchangeRate - USD to EGP rate
 * @param {Date} [now] - Calendar day to treat as today
 * @returns {{ isAnomaly: boolean, message: string, severity: string } | null}
 */
export function detectDailyAnomaly(transactions, newTransaction, accounts, exchangeRate, now = new Date()) {
  if (newTransaction.type !== "expense") return null;

  const newAmountEgp = txAmountInEgp(newTransaction, accounts, exchangeRate);
  if (newAmountEgp == null) return null;

  const today = now;
  const todayStr = getLocalDateString(today);

  // Get last 30 days of expenses (excluding today)
  const thirtyDaysAgo = new Date(today);
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  let totalLast30 = 0;
  let daysWithExpenses = 0;
  const dailySpending = {};

  transactions.forEach((tx) => {
    if (tx.type !== "expense") return;
    const txDate = new Date(tx.date);
    const txStr = getLocalDateString(txDate);

    if (txStr === todayStr) return; // Don't include today
    if (txDate < thirtyDaysAgo) return;

    const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
    if (amountEgp == null) return;

    totalLast30 += amountEgp;
    dailySpending[txStr] = (dailySpending[txStr] || 0) + amountEgp;
  });

  daysWithExpenses = Object.keys(dailySpending).length;
  if (daysWithExpenses < 5) return null; // Not enough data

  const avgDaily = totalLast30 / 30;

  // Calculate today's total including the new transaction
  let todayTotal = newAmountEgp;
  transactions.forEach((tx) => {
    if (tx.type !== "expense") return;
    const txStr = getLocalDateString(new Date(tx.date));
    if (txStr === todayStr) {
      const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
      if (amountEgp == null) return;
      todayTotal += amountEgp;
    }
  });

  const ratio = todayTotal / avgDaily;

  if (ratio >= 3) {
    return {
      isAnomaly: true,
      message: `spending_3x`,
      severity: "high",
      todayTotal,
      avgDaily,
      ratio: ratio.toFixed(1),
    };
  }

  if (ratio >= 2) {
    return {
      isAnomaly: true,
      message: `spending_2x`,
      severity: "medium",
      todayTotal,
      avgDaily,
      ratio: ratio.toFixed(1),
    };
  }

  return null;
}

/**
 * Detects if spending in a category is unusually high this month.
 * @param {Array} transactions - All transactions
 * @param {number} categoryId - The category to check
 * @param {number} newAmountEgp - The new transaction amount already converted to EGP
 * @param {Array} accounts - Accounts used to resolve currency
 * @param {number|null} exchangeRate - USD to EGP rate
 * @param {Date} [now] - Calendar month to treat as current
 * @returns {{ isAnomaly: boolean, message: string } | null}
 */
export function detectCategoryAnomaly(transactions, categoryId, newAmountEgp, accounts, exchangeRate, now = new Date()) {
  if (!categoryId) return null;
  if (newAmountEgp == null) return null;

  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Get last 3 months of expenses for this category
  const monthTotals = {};
  for (let i = 1; i <= 3; i++) {
    const m = new Date(currentYear, currentMonth - i, 1);
    const key = `${m.getFullYear()}-${m.getMonth()}`;
    monthTotals[key] = 0;
  }

  let currentMonthTotal = newAmountEgp;

  transactions.forEach((tx) => {
    if (tx.type !== "expense" || tx.category_id !== categoryId) return;
    const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
    if (amountEgp == null) return;

    const txDate = new Date(tx.date);
    const txMonth = txDate.getMonth();
    const txYear = txDate.getFullYear();

    if (txMonth === currentMonth && txYear === currentYear) {
      currentMonthTotal += amountEgp;
    } else {
      const key = `${txYear}-${txMonth}`;
      if (key in monthTotals) {
        monthTotals[key] += amountEgp;
      }
    }
  });

  const pastMonths = Object.values(monthTotals);
  const nonZeroMonths = pastMonths.filter((v) => v > 0);
  if (nonZeroMonths.length < 2) return null;

  const avgMonthly = nonZeroMonths.reduce((a, b) => a + b, 0) / nonZeroMonths.length;
  if (avgMonthly <= 0) return null;

  const ratio = currentMonthTotal / avgMonthly;

  if (ratio >= 2) {
    return {
      isAnomaly: true,
      message: "category_high",
      pct: Math.round(ratio * 100),
      currentMonthTotal,
      avgMonthly,
    };
  }

  return null;
}

/**
 * Detects if a single transaction is unusually large.
 * @param {Array} transactions - All transactions
 * @param {Object} newTransaction - The newly added transaction
 * @param {Array} accounts - Accounts used to resolve currency
 * @param {number|null} exchangeRate - USD to EGP rate
 * @returns {{ isAnomaly: boolean, message: string } | null}
 */
export function detectLargeTransaction(transactions, newTransaction, accounts, exchangeRate) {
  if (newTransaction.type !== "expense") return null;

  const newAmountEgp = txAmountInEgp(newTransaction, accounts, exchangeRate);
  if (newAmountEgp == null) return null;

  const amounts = [];
  transactions.forEach((tx) => {
    if (tx.type !== "expense") return;
    const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
    if (amountEgp == null) return;
    amounts.push(amountEgp);
  });
  if (amounts.length < 10) return null;

  amounts.sort((a, b) => a - b);
  const median = amounts[Math.floor(amounts.length / 2)];

  if (median <= 0) return null;

  const ratio = newAmountEgp / median;
  if (ratio >= 5) {
    return {
      isAnomaly: true,
      message: "large_transaction",
      ratio: ratio.toFixed(1),
      median,
    };
  }

  return null;
}
