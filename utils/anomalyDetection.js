import { getLocalDateString } from "./date";

/**
 * Lightweight spending anomaly detection engine.
 * Compares current spending against historical averages to identify unusual patterns.
 */

/**
 * Detects if today's spending is unusually high.
 * @param {Array} transactions - All transactions
 * @param {Object} newTransaction - The newly added transaction
 * @returns {{ isAnomaly: boolean, message: string, severity: string } | null}
 */
export function detectDailyAnomaly(transactions, newTransaction) {
  if (newTransaction.type !== "expense") return null;

  const today = new Date();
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

    totalLast30 += tx.amount;
    dailySpending[txStr] = (dailySpending[txStr] || 0) + tx.amount;
  });

  daysWithExpenses = Object.keys(dailySpending).length;
  if (daysWithExpenses < 5) return null; // Not enough data

  const avgDaily = totalLast30 / 30;

  // Calculate today's total including the new transaction
  let todayTotal = newTransaction.amount;
  transactions.forEach((tx) => {
    if (tx.type !== "expense") return;
    const txStr = getLocalDateString(new Date(tx.date));
    if (txStr === todayStr) todayTotal += tx.amount;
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
 * @param {number} newAmount - The amount of the new transaction
 * @returns {{ isAnomaly: boolean, message: string } | null}
 */
export function detectCategoryAnomaly(transactions, categoryId, newAmount) {
  if (!categoryId) return null;

  const now = new Date();
  const currentMonth = now.getMonth();
  const currentYear = now.getFullYear();

  // Get last 3 months of expenses for this category
  const monthTotals = {};
  for (let i = 1; i <= 3; i++) {
    const m = new Date(currentYear, currentMonth - i, 1);
    const key = `${m.getFullYear()}-${m.getMonth()}`;
    monthTotals[key] = 0;
  }

  let currentMonthTotal = newAmount;

  transactions.forEach((tx) => {
    if (tx.type !== "expense" || tx.category_id !== categoryId) return;
    const txDate = new Date(tx.date);
    const txMonth = txDate.getMonth();
    const txYear = txDate.getFullYear();

    if (txMonth === currentMonth && txYear === currentYear) {
      currentMonthTotal += tx.amount;
    } else {
      const key = `${txYear}-${txMonth}`;
      if (key in monthTotals) {
        monthTotals[key] += tx.amount;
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
 * @returns {{ isAnomaly: boolean, message: string } | null}
 */
export function detectLargeTransaction(transactions, newTransaction) {
  if (newTransaction.type !== "expense") return null;

  const expenses = transactions.filter((tx) => tx.type === "expense");
  if (expenses.length < 10) return null;

  const amounts = expenses.map((tx) => tx.amount).sort((a, b) => a - b);
  const median = amounts[Math.floor(amounts.length / 2)];

  if (median <= 0) return null;

  const ratio = newTransaction.amount / median;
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
