import AsyncStorage from "@react-native-async-storage/async-storage";
import { getLocalDateString } from "./date";
import { sumTxInEgp, txAmountInEgp } from "./money";
import { categoryLabel } from "./categoryLabel";

export const CHAT_DAILY_CAP = 30;
const TOP_CATEGORY_LIMIT = 5;

export function chatCountKey(dateStr) {
  return `spendwise.aiChatCount.${dateStr}`;
}

export function canSendChat(count) {
  return Number(count) < CHAT_DAILY_CAP;
}

function asDate(value) {
  return value instanceof Date ? value : new Date(value);
}

function localMonthKey(value) {
  return getLocalDateString(asDate(value)).slice(0, 7);
}

function categoryName(categories, categoryId, t) {
  const category = (categories || []).find((item) => item.id === categoryId);
  if (!category) return "";
  return categoryLabel(category, t);
}

export function buildMonthSnapshot({
  transactions = [],
  categories = [],
  budgets = [],
  accounts = [],
  exchangeRate = null,
  now = new Date(),
  t = (key) => key,
  topThings = [],
} = {}) {
  const month = localMonthKey(now);
  const monthTx = (transactions || []).filter(
    (tx) => localMonthKey(tx.date) === month
  );
  const monthIncome = monthTx.filter((tx) => tx.type === "income");
  const monthExpenses = monthTx.filter((tx) => tx.type === "expense");

  const incomeResult = sumTxInEgp(monthIncome, accounts, exchangeRate);
  const expenseResult = sumTxInEgp(monthExpenses, accounts, exchangeRate);

  const categoryTotals = {};
  for (const tx of monthExpenses) {
    if (tx.category_id == null) continue;
    const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
    if (amountEgp == null) continue;
    categoryTotals[tx.category_id] =
      (categoryTotals[tx.category_id] || 0) + amountEgp;
  }

  const topCategories = Object.keys(categoryTotals)
    .map((id) => ({
      name: categoryName(categories, Number(id), t),
      amount: categoryTotals[id],
    }))
    .filter((item) => item.name)
    .sort((a, b) => b.amount - a.amount)
    .slice(0, TOP_CATEGORY_LIMIT);

  const budgetRows = (budgets || []).map((budget) => {
    const spent = sumTxInEgp(
      monthExpenses.filter((tx) => tx.category_id === budget.category_id),
      accounts,
      exchangeRate
    ).total;
    const limit = Number(budget.monthly_limit) || 0;
    return {
      name: categoryName(categories, budget.category_id, t),
      limit,
      spent,
      remaining: limit - spent,
    };
  });

  return {
    month,
    income: incomeResult.total,
    expenses: expenseResult.total,
    skippedUsd: incomeResult.skippedUsd || expenseResult.skippedUsd,
    topCategories,
    topThings: Array.isArray(topThings) ? topThings : [],
    budgets: budgetRows,
  };
}

export function buildChatPrompt({ language, question, snapshot }) {
  const lang = language === "ar" ? "ar" : "en";
  return [
    "You are SpendWise, a personal finance coach.",
    "Answer the user's question using only the compact month snapshot.",
    "Do not invent transactions that are not in the snapshot.",
    "topThings are the grouped spend things for this month. Use topThings when the user asks what they spent money on. Use only the amounts in the snapshot.",
    `Write the answer in this language: ${lang}.`,
    lang === "ar"
      ? "Arabic should sound natural, including Egyptian Arabic."
      : "Keep the wording natural for that language.",
    "If the user asks to be roasted, be funny and sharp, never cruel about identity, and use the real numbers.",
    "Question:",
    String(question || "").trim(),
    "Month snapshot:",
    JSON.stringify(snapshot || {}),
  ].join("\n");
}

export async function getChatCount(dateStr = getLocalDateString()) {
  try {
    const raw = await AsyncStorage.getItem(chatCountKey(dateStr));
    const count = Number(raw);
    return Number.isFinite(count) && count > 0 ? count : 0;
  } catch {
    return 0;
  }
}

export async function incrementChatCount(dateStr = getLocalDateString()) {
  const next = (await getChatCount(dateStr)) + 1;
  await AsyncStorage.setItem(chatCountKey(dateStr), String(next));
  return next;
}
