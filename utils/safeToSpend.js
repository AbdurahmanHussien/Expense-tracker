import { getLocalDateString } from "./date";
import { sumTxInEgp } from "./money";

function asDate(value) {
  return value instanceof Date ? value : new Date(value);
}

function localDay(value) {
  return getLocalDateString(asDate(value));
}

function daysLeftIncludingToday(now) {
  const year = now.getFullYear();
  const month = now.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  return daysInMonth - now.getDate() + 1;
}

export function computeSafeToSpend({
  budgets,
  transactions,
  categories,
  accounts,
  exchangeRate,
  now = new Date(),
}) {
  if (!budgets || budgets.length === 0) {
    return { visible: false, daily: 0, spentToday: 0 };
  }

  const today = getLocalDateString(now);
  const monthKey = today.slice(0, 7);
  const budgetedIds = new Set(budgets.map((budget) => budget.category_id));
  const monthExpenses = (transactions || []).filter(
    (tx) => tx.type === "expense" && localDay(tx.date).slice(0, 7) === monthKey
  );

  const budgetedSpend = sumTxInEgp(
    monthExpenses.filter((tx) => budgetedIds.has(tx.category_id)),
    accounts,
    exchangeRate
  ).total;
  const unbudgetedSpend = sumTxInEgp(
    monthExpenses.filter((tx) => !budgetedIds.has(tx.category_id)),
    accounts,
    exchangeRate
  ).total;
  const limitTotal = budgets.reduce(
    (sum, budget) => sum + (Number(budget.monthly_limit) || 0),
    0
  );
  const remaining = limitTotal - budgetedSpend - unbudgetedSpend;
  const daysLeft = daysLeftIncludingToday(now);
  const daily = Math.max(0, remaining / daysLeft);

  const spentToday = sumTxInEgp(
    monthExpenses.filter((tx) => localDay(tx.date) === today),
    accounts,
    exchangeRate
  ).total;

  return { visible: true, daily, spentToday };
}
