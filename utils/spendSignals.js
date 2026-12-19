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
