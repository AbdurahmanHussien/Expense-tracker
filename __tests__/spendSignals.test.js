jest.mock("@react-native-async-storage/async-storage", () => {
  const store = {};
  return {
    __store: store,
    getItem: jest.fn(async (key) =>
      Object.prototype.hasOwnProperty.call(store, key) ? store[key] : null
    ),
    setItem: jest.fn(async (key, value) => {
      store[key] = String(value);
    }),
  };
});

const {
  collectSpendSignals,
  filterNewOrEscalated,
  pickStrongestSignal,
  evaluateExpenseAlerts,
  persistExpenseAlertSignals,
  spendAlertFallbackCopy,
} = require("../utils/spendSignals");
const { loadAlertState, saveAlertState } = require("../utils/alertState");
const AsyncStorage = require("@react-native-async-storage/async-storage");

test("no signals means no alert", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 10, newTotal: 20, limit: 100, categoryId: 1 },
    dailyAnomaly: null,
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([]);
  expect(pickStrongestSignal(signals)).toBeNull();
});

test("budget crossing 100 beats a daily 2x", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 90, newTotal: 120, limit: 100, categoryId: 1 },
    dailyAnomaly: { ratio: 2.1 },
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(pickStrongestSignal(signals).id).toBe("budget_100");
});

test("already fired daily_3x does not fire again the same day", () => {
  const signals = [{ id: "daily_3x", level: 3 }];
  const state = { daily: { date: "2026-12-20", level: 3 } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual([]);
});

test("daily 2x can escalate to 3x", () => {
  const signals = [{ id: "daily_3x", level: 3 }];
  const state = { daily: { date: "2026-12-20", level: 2 } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual(signals);
});

test("budget 80 crossing emits budget_80 with categoryId and level 80", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 70, newTotal: 85, limit: 100, categoryId: 4 },
    dailyAnomaly: null,
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([{ id: "budget_80", level: 80, categoryId: 4 }]);
});

test("crossing 100 emits budget_100 even if 80 was also crossed", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 70, newTotal: 110, limit: 100, categoryId: 2 },
    dailyAnomaly: null,
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([{ id: "budget_100", level: 100, categoryId: 2 }]);
});

test("already-over-budget expense does not re-emit budget signals", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 110, newTotal: 130, limit: 100, categoryId: 1 },
    dailyAnomaly: null,
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([]);
});

test("string daily ratio 2.1 maps to daily_2x level 2", () => {
  const signals = collectSpendSignals({
    budget: null,
    dailyAnomaly: { ratio: "2.1" },
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([{ id: "daily_2x", level: 2 }]);
});

test("string daily ratio 3.0 maps to daily_3x level 3", () => {
  const signals = collectSpendSignals({
    budget: null,
    dailyAnomaly: { ratio: "3.0" },
    categoryAnomaly: null,
    largeAnomaly: null,
  });
  expect(signals).toEqual([{ id: "daily_3x", level: 3 }]);
});

test("category_high and large_transaction use level 1 and keep categoryId", () => {
  const signals = collectSpendSignals({
    budget: { previousTotal: 10, newTotal: 20, limit: 100, categoryId: 7 },
    dailyAnomaly: null,
    categoryAnomaly: { isAnomaly: true, message: "category_high" },
    largeAnomaly: { isAnomaly: true, message: "large_transaction" },
  });
  expect(signals).toEqual(
    expect.arrayContaining([
      { id: "category_high", level: 1, categoryId: 7 },
      { id: "large_transaction", level: 1 },
    ])
  );
  expect(signals).toHaveLength(2);
});

test("category_high uses input categoryId when there is no budget", () => {
  const signals = collectSpendSignals({
    budget: null,
    dailyAnomaly: null,
    categoryAnomaly: { isAnomaly: true, message: "category_high" },
    largeAnomaly: null,
    categoryId: 9,
  });
  expect(signals).toEqual([{ id: "category_high", level: 1, categoryId: 9 }]);
});

test("pickStrongestSignal follows the one-alert order", () => {
  const ordered = [
    { id: "daily_2x", level: 2 },
    { id: "budget_80", level: 80, categoryId: 1 },
    { id: "category_high", level: 1, categoryId: 1 },
    { id: "large_transaction", level: 1 },
    { id: "daily_3x", level: 3 },
    { id: "budget_100", level: 100, categoryId: 1 },
  ];
  expect(pickStrongestSignal(ordered).id).toBe("budget_100");
  expect(pickStrongestSignal(ordered.slice(0, 5)).id).toBe("daily_3x");
  expect(pickStrongestSignal(ordered.slice(0, 4)).id).toBe("large_transaction");
  expect(pickStrongestSignal(ordered.slice(0, 3)).id).toBe("category_high");
  expect(pickStrongestSignal(ordered.slice(0, 2)).id).toBe("budget_80");
  expect(pickStrongestSignal(ordered.slice(0, 1)).id).toBe("daily_2x");
  expect(pickStrongestSignal([])).toBeNull();
});

test("empty state fires first-time signals", () => {
  const signals = [
    { id: "daily_2x", level: 2 },
    { id: "budget_80", level: 80, categoryId: 1 },
    { id: "category_high", level: 1, categoryId: 1 },
    { id: "large_transaction", level: 1 },
  ];
  expect(filterNewOrEscalated(signals, {}, "2026-12-20", "2026-12")).toEqual(signals);
  expect(filterNewOrEscalated(signals, null, "2026-12-20", "2026-12")).toEqual(signals);
});

test("daily signal fires again on a new local date", () => {
  const signals = [{ id: "daily_3x", level: 3 }];
  const state = { daily: { date: "2026-12-19", level: 3 } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual(signals);
});

test("budget 80 can escalate to 100 in the same month", () => {
  const signals = [{ id: "budget_100", level: 100, categoryId: 1 }];
  const state = { budgets: { "2026-12": { 1: 80 } } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual(signals);
});

test("same budget level is dropped for the same month and category", () => {
  const signals = [{ id: "budget_80", level: 80, categoryId: 1 }];
  const state = { budgets: { "2026-12": { 1: 80 } } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual([]);
});

test("category_high is dropped once stored for that month and category", () => {
  const signals = [{ id: "category_high", level: 1, categoryId: 3 }];
  const state = { categories: { "2026-12": { 3: true } } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual([]);
});

test("large_transaction stays eligible and is not stored as daily memory", () => {
  const signals = [{ id: "large_transaction", level: 1 }];
  const state = { daily: { date: "2026-12-20", level: 3 } };
  expect(filterNewOrEscalated(signals, state, "2026-12-20", "2026-12")).toEqual(signals);
});

describe("alertState persistence", () => {
  beforeEach(() => {
    Object.keys(AsyncStorage.__store).forEach((key) => {
      delete AsyncStorage.__store[key];
    });
    AsyncStorage.getItem.mockClear();
    AsyncStorage.setItem.mockClear();
    AsyncStorage.getItem.mockImplementation(async (key) =>
      Object.prototype.hasOwnProperty.call(AsyncStorage.__store, key)
        ? AsyncStorage.__store[key]
        : null
    );
  });

  test("saveAlertState writes JSON under spendwise.alertState", async () => {
    const state = {
      daily: { date: "2026-12-20", level: 3 },
      budgets: { "2026-12": { 1: 100 } },
      categories: { "2026-12": { 1: true } },
    };
    await saveAlertState(state);
    expect(AsyncStorage.setItem).toHaveBeenCalledWith(
      "spendwise.alertState",
      JSON.stringify(state)
    );
    await expect(loadAlertState()).resolves.toEqual(state);
  });

  test("loadAlertState returns empty object when nothing is stored", async () => {
    await expect(loadAlertState()).resolves.toEqual({});
  });

  test("loadAlertState treats storage failure as empty state", async () => {
    AsyncStorage.getItem.mockRejectedValueOnce(new Error("storage down"));
    await expect(loadAlertState()).resolves.toEqual({});
  });
});

describe("evaluateExpenseAlerts", () => {
  const now = new Date(2026, 11, 20, 0, 30, 0);

  beforeEach(() => {
    Object.keys(AsyncStorage.__store).forEach((key) => {
      delete AsyncStorage.__store[key];
    });
    AsyncStorage.getItem.mockClear();
    AsyncStorage.setItem.mockClear();
    AsyncStorage.getItem.mockImplementation(async (key) =>
      Object.prototype.hasOwnProperty.call(AsyncStorage.__store, key)
        ? AsyncStorage.__store[key]
        : null
    );
  });

  test("returns null when no signals fire", async () => {
    const result = await evaluateExpenseAlerts({
      budget: { previousTotal: 10, newTotal: 20, limit: 100, categoryId: 1 },
      dailyAnomaly: null,
      categoryAnomaly: null,
      largeAnomaly: null,
      categoryId: 1,
      now,
    });
    expect(result).toBeNull();
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
  });

  test("returns surviving signals without saving until persist", async () => {
    const result = await evaluateExpenseAlerts({
      budget: { previousTotal: 90, newTotal: 120, limit: 100, categoryId: 1 },
      dailyAnomaly: { ratio: "2.1" },
      categoryAnomaly: null,
      largeAnomaly: null,
      categoryId: 1,
      now,
    });
    expect(result.strongest.id).toBe("budget_100");
    expect(result.signals.map((s) => s.id).sort()).toEqual(["budget_100", "daily_2x"]);
    expect(AsyncStorage.setItem).not.toHaveBeenCalled();
    await persistExpenseAlertSignals(result.signals, now);
    await expect(loadAlertState()).resolves.toEqual({
      daily: { date: "2026-12-20", level: 2 },
      budgets: { "2026-12": { 1: 100 } },
    });
  });

  test("second expense on a day already at 3x does not alert again", async () => {
    const first = await evaluateExpenseAlerts({
      budget: null,
      dailyAnomaly: { ratio: "3.2" },
      categoryAnomaly: null,
      largeAnomaly: null,
      now,
    });
    expect(first.strongest.id).toBe("daily_3x");
    await persistExpenseAlertSignals(first.signals, now);

    const second = await evaluateExpenseAlerts({
      budget: null,
      dailyAnomaly: { ratio: "3.4" },
      categoryAnomaly: null,
      largeAnomaly: null,
      now,
    });
    expect(second).toBeNull();
  });

  test("unpersisted daily_3x can retry after a failed send", async () => {
    const first = await evaluateExpenseAlerts({
      budget: null,
      dailyAnomaly: { ratio: "3.2" },
      categoryAnomaly: null,
      largeAnomaly: null,
      now,
    });
    expect(first.strongest.id).toBe("daily_3x");

    const retry = await evaluateExpenseAlerts({
      budget: null,
      dailyAnomaly: { ratio: "3.4" },
      categoryAnomaly: null,
      largeAnomaly: null,
      now,
    });
    expect(retry.strongest.id).toBe("daily_3x");
  });

  test("budget_80 and budget_100 use distinct fallback copy keys", () => {
    const t = (key) => key;
    expect(spendAlertFallbackCopy({ id: "budget_80" }, t, { category: "Food" })).toEqual({
      title: "anomaly.stopBudget80Title",
      body: "anomaly.stopBudget80Body",
    });
    expect(spendAlertFallbackCopy({ id: "budget_100" }, t, { category: "Food" })).toEqual({
      title: "anomaly.stopBudgetTitle",
      body: "anomaly.stopBudgetBody",
    });
  });
});
