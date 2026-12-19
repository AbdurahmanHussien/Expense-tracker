import { detectDailyAnomaly, detectCategoryAnomaly, detectLargeTransaction } from "./anomalyDetection";
import { evaluateExpenseAlerts, persistExpenseAlertSignals } from "./spendSignals";
import { buildRoastSummary, composeSpendNotification, getAiCoachSettings } from "./roast";
import { notifySpendAlert } from "./notifications";
import { txAmountInEgp, spendTotalsSkippedUsd } from "./money";
import { categoryLabel } from "./categoryLabel";

export async function runNewExpenseAlert({
  expense,
  history,
  accounts,
  exchangeRate,
  budgets,
  categories,
  t,
  language,
}) {
  let budgetInput = null;
  if (expense.category_id) {
    const budget = (budgets || []).find((b) => b.category_id === expense.category_id);
    if (budget && budget.monthly_limit > 0) {
      const currentMonth = expense.date.getMonth();
      const currentYear = expense.date.getFullYear();
      let previousTotal = 0;
      (history || []).forEach((tx) => {
        if (tx.type === "expense" && tx.category_id === expense.category_id) {
          const d = new Date(tx.date);
          if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
            const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
            if (amountEgp == null) return;
            previousTotal += amountEgp;
          }
        }
      });
      const newAmountEgp = txAmountInEgp(expense, accounts, exchangeRate);
      budgetInput = {
        previousTotal,
        newTotal: previousTotal + (newAmountEgp == null ? 0 : newAmountEgp),
        limit: budget.monthly_limit,
        categoryId: expense.category_id,
      };
    }
  }

  const dailyAnomaly = detectDailyAnomaly(
    history,
    expense,
    accounts,
    exchangeRate
  );

  let categoryAnomaly = null;
  if (expense.category_id) {
    const newAmountEgp = txAmountInEgp(expense, accounts, exchangeRate);
    if (newAmountEgp != null) {
      categoryAnomaly = detectCategoryAnomaly(
        history,
        expense.category_id,
        newAmountEgp,
        accounts,
        exchangeRate
      );
    }
  }

  const largeAnomaly = detectLargeTransaction(
    history,
    expense,
    accounts,
    exchangeRate
  );

  const alert = await evaluateExpenseAlerts({
    budget: budgetInput,
    dailyAnomaly,
    categoryAnomaly,
    largeAnomaly,
    categoryId: expense.category_id,
    accounts,
    exchangeRate,
    expense,
  });

  if (!alert?.strongest) return null;

  const cat = (categories || []).find((c) => c.id === expense.category_id);
  const catName = cat ? categoryLabel(cat, t) : "";
  const settings = await getAiCoachSettings();
  const amountEgp = txAmountInEgp(expense, accounts, exchangeRate);
  const totalsComplete = !spendTotalsSkippedUsd(
    [...(history || []), expense],
    accounts,
    exchangeRate
  );
  const summary = buildRoastSummary({
    language,
    amountEgp: amountEgp == null ? undefined : amountEgp,
    category: catName,
    description: expense.description,
    todayTotal: dailyAnomaly?.todayTotal,
    avgDaily: dailyAnomaly?.avgDaily,
    ratio: dailyAnomaly?.ratio != null ? Number(dailyAnomaly.ratio) : undefined,
    categoryMonthTotal: categoryAnomaly?.currentMonthTotal,
    categoryUsual: categoryAnomaly?.avgMonthly,
    budgetLimit: budgetInput?.limit,
    budgetSpent: budgetInput?.newTotal,
    budgetRemaining:
      budgetInput != null ? budgetInput.limit - budgetInput.newTotal : undefined,
    signals: alert.signals,
  });
  const copy = await composeSpendNotification({
    summary,
    apiKey: settings.apiKey,
    enabled: settings.enabled,
    totalsComplete,
    t,
    largeRatio: largeAnomaly?.ratio,
  });
  const sent = await notifySpendAlert({ title: copy.title, body: copy.body });
  if (sent) {
    await persistExpenseAlertSignals(alert.signals);
  }
  return { alert, copy, sent, totalsComplete };
}
