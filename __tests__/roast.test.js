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
    removeItem: jest.fn(async (key) => {
      delete store[key];
    }),
  };
});

const {
  buildRoastSummary,
  buildRoastPrompt,
  parseRoastResponse,
  composeSpendNotification,
  getAiCoachSettings,
  saveGeminiApiKey,
  setAiRoastEnabled,
} = require("../utils/roast");
const AsyncStorage = require("@react-native-async-storage/async-storage");

beforeEach(() => {
  for (const key of Object.keys(AsyncStorage.__store)) {
    delete AsyncStorage.__store[key];
  }
});

test("summary omits photos and history", () => {
  const summary = buildRoastSummary({
    language: "en",
    amountEgp: 800,
    category: "Food",
    description: "Dinner",
    todayTotal: 800,
    avgDaily: 200,
    ratio: 4,
    signals: ["daily_3x"],
    photos: ["secret.jpg"],
    history: [{ amount: 1 }],
  });
  expect(summary.photos).toBeUndefined();
  expect(summary.history).toBeUndefined();
  expect(summary.amountEgp).toBe(800);
});

test("summary copies only listed fields", () => {
  const summary = buildRoastSummary({
    language: "ar",
    amountEgp: 150,
    category: "Food",
    description: "Lunch",
    todayTotal: 400,
    avgDaily: 200,
    ratio: 2,
    categoryMonthTotal: 900,
    categoryUsual: 500,
    budgetLimit: 1000,
    budgetSpent: 800,
    budgetRemaining: 200,
    signals: ["budget_80"],
    photos: ["secret.jpg"],
    history: [{ amount: 1 }],
    apiKey: "k",
    notes: "private",
    accountName: "Cash",
  });

  expect(Object.keys(summary).sort()).toEqual(
    [
      "amountEgp",
      "avgDaily",
      "budgetLimit",
      "budgetRemaining",
      "budgetSpent",
      "category",
      "categoryMonthTotal",
      "categoryUsual",
      "description",
      "language",
      "ratio",
      "signals",
      "todayTotal",
    ].sort()
  );
  expect(summary.language).toBe("ar");
  expect(summary.budgetRemaining).toBe(200);
  expect(summary.signals).toEqual(["budget_80"]);
  expect(summary.apiKey).toBeUndefined();
  expect(summary.notes).toBeUndefined();
  expect(summary.accountName).toBeUndefined();
});

test("prompt asks for JSON roast in the summary language", () => {
  const prompt = buildRoastPrompt({
    language: "ar",
    amountEgp: 800,
    category: "Food",
    description: "Dinner",
    todayTotal: 800,
    avgDaily: 200,
    ratio: 4,
    signals: ["daily_3x"],
  });

  expect(prompt).toMatch(/"title"/);
  expect(prompt).toMatch(/"body"/);
  expect(prompt.toLowerCase()).toMatch(/json/);
  expect(prompt.toLowerCase()).toMatch(/say/);
  expect(prompt.toLowerCase()).toMatch(/funny|sharp/);
  expect(prompt).toMatch(/40/);
  expect(prompt).toMatch(/140/);
  expect(prompt.toLowerCase()).toMatch(/stop|slow down/);
  expect(prompt).toMatch(/ar/);
  expect(prompt).toMatch(/800/);
  expect(prompt).toMatch(/Food/);
  expect(prompt).toMatch(/Dinner/);
  expect(prompt).not.toMatch(/secret\.jpg/);
});

test("parse accepts raw JSON title and body", () => {
  expect(parseRoastResponse('{"title":"Slow down","body":"You spent 4x today."}')).toEqual({
    title: "Slow down",
    body: "You spent 4x today.",
  });
});

test("parse accepts a fenced json block", () => {
  const text = '```json\n{"title":"Hold up","body":"Food is running hot."}\n```';
  expect(parseRoastResponse(text)).toEqual({
    title: "Hold up",
    body: "Food is running hot.",
  });
});

test("parse rejects missing title or body", () => {
  expect(parseRoastResponse('{"title":"Only title"}')).toBeNull();
  expect(parseRoastResponse('{"body":"Only body"}')).toBeNull();
  expect(parseRoastResponse('{"title":"","body":"Has body"}')).toBeNull();
  expect(parseRoastResponse("not json")).toBeNull();
});

test("invalid JSON falls back", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3 },
    apiKey: "k",
    t,
    generate: async () => ({ ok: true, text: "not json" }),
  });
  expect(result.source).toBe("fallback");
});

test("quota falls back", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3 },
    apiKey: "k",
    t,
    generate: async () => ({ ok: false, reason: "quota" }),
  });
  expect(result.source).toBe("fallback");
});

test("valid AI JSON is used", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3, amountEgp: 800 },
    apiKey: "k",
    t,
    generate: async () => ({
      ok: true,
      text: '{"title":"Easy there","body":"That dinner made today 4x normal."}',
    }),
  });
  expect(result).toEqual({
    title: "Easy there",
    body: "That dinner made today 4x normal.",
    source: "ai",
  });
});

test("fenced AI JSON is used", async () => {
  const t = (key) => key;
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3 },
    apiKey: "k",
    t,
    generate: async () => ({
      ok: true,
      text: '```json\n{"title":"Hold up","body":"Stop for today."}\n```',
    }),
  });
  expect(result).toEqual({
    title: "Hold up",
    body: "Stop for today.",
    source: "ai",
  });
});

test("fallback uses the strongest signal copy", async () => {
  const t = (key, extras) => {
    if (key === "anomaly.stopBudget80Body") return `80:${extras.category}`;
    if (key === "anomaly.stopBudgetBody") return `100:${extras.category}`;
    if (key === "anomaly.stopDailyBody") return `daily:${extras.ratio}`;
    return key;
  };

  const budget80 = await composeSpendNotification({
    summary: {
      language: "en",
      category: "Food",
      ratio: 2,
      signals: [{ id: "daily_2x", level: 2 }, { id: "budget_80", level: 80 }],
    },
    apiKey: "k",
    t,
    generate: async () => ({ ok: false, reason: "quota" }),
  });
  expect(budget80).toEqual({
    title: "anomaly.stopBudget80Title",
    body: "80:Food",
    source: "fallback",
  });

  const budget100 = await composeSpendNotification({
    summary: {
      language: "en",
      category: "Food",
      ratio: 4,
      signals: ["daily_3x", "budget_100"],
    },
    apiKey: "k",
    t,
    generate: async () => ({ ok: true, text: "not json" }),
  });
  expect(budget100).toEqual({
    title: "anomaly.stopBudgetTitle",
    body: "100:Food",
    source: "fallback",
  });
});

test("large transaction fallback uses the large ratio", async () => {
  const t = (key, extras) => {
    if (key === "anomaly.stopLargeBody") return `large:${extras.ratio}`;
    if (key === "anomaly.stopDailyBody") return `daily:${extras.ratio}`;
    return key;
  };

  const summary = buildRoastSummary({
    language: "en",
    amountEgp: 900,
    category: "Food",
    ratio: 3,
    signals: ["large_transaction", "budget_80"],
    largeRatio: 8,
    photos: ["secret.jpg"],
  });

  expect(summary.ratio).toBe(3);
  expect(summary.largeRatio).toBeUndefined();
  expect(summary.photos).toBeUndefined();

  const result = await composeSpendNotification({
    summary,
    largeRatio: 8,
    apiKey: "k",
    t,
    generate: async () => ({ ok: false, reason: "quota" }),
  });

  expect(result).toEqual({
    title: "anomaly.stopLargeTitle",
    body: "large:8",
    source: "fallback",
  });
  expect(result.body).not.toBe("large:3");
  expect(result.body).not.toBe("daily:3");
});

test("compose sends the roast prompt and api key to generate", async () => {
  const generate = jest.fn(async () => ({
    ok: true,
    text: '{"title":"Easy there","body":"Slow down."}',
  }));
  const summary = {
    language: "en",
    amountEgp: 800,
    category: "Food",
    signals: ["daily_3x"],
    ratio: 4,
  };

  await composeSpendNotification({
    summary,
    apiKey: "test-key",
    t: (key) => key,
    generate,
  });

  expect(generate).toHaveBeenCalledTimes(1);
  const args = generate.mock.calls[0][0];
  expect(args.apiKey).toBe("test-key");
  expect(args.prompt).toMatch(/"title"/);
  expect(args.prompt).toMatch(/"body"/);
  expect(args.prompt).toMatch(/800/);
  expect(args.prompt).toMatch(/Food/);
  expect(args.prompt).toMatch(/en/);
});

test("incomplete USD totals use fallback even with a key", async () => {
  const t = (key) => key;
  const generate = jest.fn(async () => ({
    ok: true,
    text: "{\"title\":\"AI\",\"body\":\"Nope\"}",
  }));
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["daily_3x"], ratio: 3, todayTotal: 400 },
    apiKey: "k",
    enabled: true,
    totalsComplete: false,
    t,
    generate,
  });
  expect(result.source).toBe("fallback");
  expect(generate).not.toHaveBeenCalled();
});

test("disabled AI uses fallback even with a key", async () => {
  const t = (key) => key;
  const generate = jest.fn(async () => ({
    ok: true,
    text: "{\"title\":\"AI\",\"body\":\"Nope\"}",
  }));
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["budget_100"] },
    apiKey: "k",
    enabled: false,
    t,
    generate,
  });
  expect(result.source).toBe("fallback");
  expect(generate).not.toHaveBeenCalled();
});

test("missing key uses fallback and does not call generate", async () => {
  const generate = jest.fn(async () => ({
    ok: true,
    text: '{"title":"AI","body":"Nope"}',
  }));
  const result = await composeSpendNotification({
    summary: { language: "en", signals: ["budget_100"] },
    apiKey: "",
    enabled: true,
    t: (key) => key,
    generate,
  });
  expect(result.source).toBe("fallback");
  expect(generate).not.toHaveBeenCalled();
});

test("no saved key keeps roasting disabled", async () => {
  await expect(getAiCoachSettings()).resolves.toEqual({
    apiKey: "",
    enabled: false,
  });
});

test("saving a key defaults roasting on", async () => {
  await saveGeminiApiKey("test-key");
  await expect(getAiCoachSettings()).resolves.toEqual({
    apiKey: "test-key",
    enabled: true,
  });
});

test("roast toggle can turn AI off after a key is saved", async () => {
  await saveGeminiApiKey("test-key");
  await setAiRoastEnabled(false);
  await expect(getAiCoachSettings()).resolves.toEqual({
    apiKey: "test-key",
    enabled: false,
  });
});
