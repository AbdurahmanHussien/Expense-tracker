import { getLocalDateString } from "./date";
import { loadAlertState, saveAlertState } from "./alertState";

const SIGNAL_RANK = {
  budget_100: 6,
  daily_3x: 5,
  large_transaction: 4,
  category_high: 3,
  budget_80: 2,
  daily_2x: 1,
};

function resolveCategoryId(input) {
  if (input.categoryId != null) return input.categoryId;
  if (input.budget?.categoryId != null) return input.budget.categoryId;
  if (input.categoryAnomaly?.categoryId != null) return input.categoryAnomaly.categoryId;
  return undefined;
}

export function collectSpendSignals(input = {}) {
  const signals = [];
  const categoryId = resolveCategoryId(input);
  const budget = input.budget;

  if (budget && budget.limit != null) {
    const previousTotal = Number(budget.previousTotal);
    const newTotal = Number(budget.newTotal);
    const limit = Number(budget.limit);
    const crossed100 = newTotal >= limit && previousTotal < limit;
    const crossed80 =
      newTotal >= limit * 0.8 && previousTotal < limit * 0.8 && !crossed100;

    if (crossed100) {
      signals.push({ id: "budget_100", level: 100, categoryId: budget.categoryId ?? categoryId });
    } else if (crossed80) {
      signals.push({ id: "budget_80", level: 80, categoryId: budget.categoryId ?? categoryId });
    }
  }

  if (input.dailyAnomaly) {
    const ratio = Number(input.dailyAnomaly.ratio);
    if (ratio >= 3) {
      signals.push({ id: "daily_3x", level: 3 });
    } else if (ratio >= 2) {
      signals.push({ id: "daily_2x", level: 2 });
    }
  }

  if (input.categoryAnomaly) {
    const signal = { id: "category_high", level: 1 };
    if (categoryId != null) signal.categoryId = categoryId;
    signals.push(signal);
  }

  if (input.largeAnomaly) {
    signals.push({ id: "large_transaction", level: 1 });
  }

  return signals;
}

export function pickStrongestSignal(signals) {
  if (!signals || signals.length === 0) return null;

  let strongest = null;
  let strongestRank = 0;

  for (const signal of signals) {
    const rank = SIGNAL_RANK[signal.id] || 0;
    if (rank > strongestRank) {
      strongest = signal;
      strongestRank = rank;
    }
  }

  return strongest;
}

export function filterNewOrEscalated(signals, state, today, month) {
  const alertState = state || {};

  return (signals || []).filter((signal) => {
    if (signal.id === "daily_2x" || signal.id === "daily_3x") {
      const stored = alertState.daily;
      if (stored && stored.date === today && signal.level <= stored.level) {
        return false;
      }
      return true;
    }

    if (signal.id === "budget_80" || signal.id === "budget_100") {
      const storedLevel = alertState.budgets?.[month]?.[signal.categoryId];
      if (storedLevel != null && signal.level <= storedLevel) {
        return false;
      }
      return true;
    }

    if (signal.id === "category_high") {
      return !alertState.categories?.[month]?.[signal.categoryId];
    }

    if (signal.id === "large_transaction") {
      return true;
    }

    return true;
  });
}

function cloneAlertState(state) {
  const source = state && typeof state === "object" && !Array.isArray(state) ? state : {};
  const next = { ...source };

  if (source.daily && typeof source.daily === "object") {
    next.daily = { ...source.daily };
  }

  if (source.budgets && typeof source.budgets === "object") {
    next.budgets = {};
    for (const [monthKey, levels] of Object.entries(source.budgets)) {
      next.budgets[monthKey] = levels && typeof levels === "object" ? { ...levels } : {};
    }
  }

  if (source.categories && typeof source.categories === "object") {
    next.categories = {};
    for (const [monthKey, flags] of Object.entries(source.categories)) {
      next.categories[monthKey] = flags && typeof flags === "object" ? { ...flags } : {};
    }
  }

  return next;
}

function rememberFiredSignals(state, signals, today, month) {
  const next = cloneAlertState(state);

  for (const signal of signals) {
    if (signal.id === "daily_2x" || signal.id === "daily_3x") {
      next.daily = { date: today, level: signal.level };
    } else if (signal.id === "budget_80" || signal.id === "budget_100") {
      if (!next.budgets) next.budgets = {};
      if (!next.budgets[month]) next.budgets[month] = {};
      next.budgets[month][signal.categoryId] = signal.level;
    } else if (signal.id === "category_high") {
      if (!next.categories) next.categories = {};
      if (!next.categories[month]) next.categories[month] = {};
      next.categories[month][signal.categoryId] = true;
    }
  }

  return next;
}

export async function evaluateExpenseAlerts(args = {}) {
  const now = args.now instanceof Date ? args.now : new Date();
  const today = getLocalDateString(now);
  const month = today.slice(0, 7);
  const state = await loadAlertState();
  const collected = collectSpendSignals({
    budget: args.budget,
    dailyAnomaly: args.dailyAnomaly,
    categoryAnomaly: args.categoryAnomaly,
    largeAnomaly: args.largeAnomaly,
    categoryId: args.categoryId,
  });
  const signals = filterNewOrEscalated(collected, state, today, month);

  if (signals.length === 0) return null;

  return { signals, strongest: pickStrongestSignal(signals) };
}

export async function persistExpenseAlertSignals(signals, now = new Date()) {
  if (!signals || signals.length === 0) return;
  const today = getLocalDateString(now);
  const month = today.slice(0, 7);
  const state = await loadAlertState();
  await saveAlertState(rememberFiredSignals(state, signals, today, month));
}

export function spendAlertFallbackCopy(strongest, t, extras = {}) {
  const id = strongest?.id;
  if (id === "daily_2x" || id === "daily_3x") {
    return {
      title: t("anomaly.stopDailyTitle"),
      body: t("anomaly.stopDailyBody", { ratio: extras.dailyAnomaly?.ratio }),
    };
  }
  if (id === "budget_80") {
    return {
      title: t("anomaly.stopBudget80Title"),
      body: t("anomaly.stopBudget80Body", { category: extras.category }),
    };
  }
  if (id === "budget_100") {
    return {
      title: t("anomaly.stopBudgetTitle"),
      body: t("anomaly.stopBudgetBody", { category: extras.category }),
    };
  }
  if (id === "category_high") {
    return {
      title: t("anomaly.stopCategoryTitle"),
      body: t("anomaly.stopCategoryBody", { category: extras.category }),
    };
  }
  return {
    title: t("anomaly.stopLargeTitle"),
    body: t("anomaly.stopLargeBody", { ratio: extras.largeAnomaly?.ratio }),
  };
}
