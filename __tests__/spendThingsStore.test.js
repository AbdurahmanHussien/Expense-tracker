const { resolveThingGroups, thingGroupsCacheKey } = require("../utils/spendThingsStore");

function memoryStorage(seed = {}) {
  const data = { ...seed };
  return {
    data,
    getItem: async (key) => (key in data ? data[key] : null),
    setItem: async (key, value) => {
      data[key] = value;
    },
  };
}

const txs = [
  { type: "expense", description: "عرفة" },
  { type: "expense", description: "طلبات من عرفة" },
];

test("cache key changes when the description set changes", () => {
  expect(thingGroupsCacheKey(["عرفة", "اكل"])).not.toBe(
    thingGroupsCacheKey(["عرفة"])
  );
});

test("reuses cache and does not call Gemini", async () => {
  const groups = [
    { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
  ];
  const storage = memoryStorage({
    [thingGroupsCacheKey(["عرفة", "طلبات من عرفة"])]: JSON.stringify(groups),
  });
  const generateGeminiText = jest.fn();

  const result = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage,
  });

  expect(result).toEqual({ groups, source: "cache" });
  expect(generateGeminiText).not.toHaveBeenCalled();
});

test("falls back to identical descriptions when Gemini fails and keeps a good cache", async () => {
  const cached = [{ name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] }];
  const key = thingGroupsCacheKey(["عرفة", "طلبات من عرفة"]);
  const storage = memoryStorage({ [key]: JSON.stringify(cached) });
  const generateGeminiText = jest.fn(async () => ({ ok: false, reason: "quota" }));

  const missStorage = memoryStorage();
  const failed = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage: missStorage,
  });
  expect(failed.source).toBe("fallback");
  expect(failed.groups).toEqual([
    { name: "طلبات من عرفة", descriptions: ["طلبات من عرفة"] },
    { name: "عرفة", descriptions: ["عرفة"] },
  ]);

  const kept = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage,
  });
  expect(kept).toEqual({ groups: cached, source: "cache" });
});

test("saves Gemini groups on success", async () => {
  const storage = memoryStorage();
  const groups = [{ name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] }];
  const generateGeminiText = jest.fn(async () => ({
    ok: true,
    text: JSON.stringify({ groups }),
  }));

  const result = await resolveThingGroups({
    transactions: txs,
    apiKey: "key",
    generateGeminiText,
    storage,
  });

  expect(result).toEqual({ groups, source: "gemini" });
  expect(JSON.parse(storage.data[thingGroupsCacheKey(["عرفة", "طلبات من عرفة"])])).toEqual(groups);
});
