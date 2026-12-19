const {
  generateGeminiText,
  GEMINI_MODEL,
  GEMINI_TIMEOUT_MS,
} = require("../utils/gemini");

const GEMINI_URL =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent";

function successResponse(text) {
  return {
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [{ content: { parts: [{ text }] } }],
    }),
  };
}

test("missing key does not call fetch", async () => {
  const fetchImpl = jest.fn();
  const result = await generateGeminiText({ apiKey: "", prompt: "hi", fetchImpl });
  expect(result).toEqual({ ok: false, reason: "no_key" });
  expect(fetchImpl).not.toHaveBeenCalled();
});

test("undefined key does not call fetch", async () => {
  const fetchImpl = jest.fn();
  const result = await generateGeminiText({ prompt: "hi", fetchImpl });
  expect(result).toEqual({ ok: false, reason: "no_key" });
  expect(fetchImpl).not.toHaveBeenCalled();
});

test("whitespace-only key does not call fetch", async () => {
  const fetchImpl = jest.fn();
  const result = await generateGeminiText({
    apiKey: "   ",
    prompt: "hi",
    fetchImpl,
  });
  expect(result).toEqual({ ok: false, reason: "no_key" });
  expect(fetchImpl).not.toHaveBeenCalled();
});

test("429 becomes quota", async () => {
  const fetchImpl = jest.fn(async () => ({
    ok: false,
    status: 429,
    json: async () => ({}),
  }));
  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
  });
  expect(result).toEqual({ ok: false, reason: "quota" });
});

test("non-OK HTTP becomes http", async () => {
  const fetchImpl = jest.fn(async () => ({
    ok: false,
    status: 500,
    json: async () => ({}),
  }));
  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
  });
  expect(result).toEqual({ ok: false, reason: "http" });
});

test("reads candidate text", async () => {
  const fetchImpl = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      candidates: [
        { content: { parts: [{ text: '{"title":"Hi","body":"There"}' }] } },
      ],
    }),
  }));
  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
  });
  expect(result.ok).toBe(true);
  expect(result.text).toContain("Hi");
});

test("empty candidate text becomes empty", async () => {
  const fetchImpl = jest.fn(async () => successResponse(""));
  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
  });
  expect(result).toEqual({ ok: false, reason: "empty" });
});

test("missing candidate text becomes empty", async () => {
  const fetchImpl = jest.fn(async () => ({
    ok: true,
    status: 200,
    json: async () => ({ candidates: [] }),
  }));
  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
  });
  expect(result).toEqual({ ok: false, reason: "empty" });
});

test("POSTs generateContent with model, key header, and prompt body", async () => {
  const fetchImpl = jest.fn(async () => successResponse("ok"));
  await generateGeminiText({
    apiKey: "test-key",
    prompt: "spend less",
    fetchImpl,
  });

  expect(fetchImpl).toHaveBeenCalledTimes(1);
  const [url, options] = fetchImpl.mock.calls[0];
  expect(url).toBe(GEMINI_URL);
  expect(url).toContain(GEMINI_MODEL);
  expect(options.method).toBe("POST");
  expect(options.headers["x-goog-api-key"]).toBe("test-key");
  expect(options.headers["Content-Type"]).toBe("application/json");
  expect(JSON.parse(options.body)).toEqual({
    contents: [{ parts: [{ text: "spend less" }] }],
  });
  expect(options.signal).toBeDefined();
});

test("exports Flash-Lite model and 8s timeout", () => {
  expect(GEMINI_MODEL).toBe("gemini-3.5-flash-lite");
  expect(GEMINI_TIMEOUT_MS).toBe(8000);
});

test("abort becomes timeout", async () => {
  const fetchImpl = jest.fn((_url, options) => {
    return new Promise((_resolve, reject) => {
      options.signal.addEventListener("abort", () => {
        const error = new Error("Aborted");
        error.name = "AbortError";
        reject(error);
      });
    });
  });

  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
    timeoutMs: 20,
  });
  expect(result).toEqual({ ok: false, reason: "timeout" });
});

test("abort while reading body becomes timeout", async () => {
  const fetchImpl = jest.fn(async (_url, options) => ({
    ok: true,
    status: 200,
    json: () =>
      new Promise((_resolve, reject) => {
        options.signal.addEventListener("abort", () => {
          const error = new Error("Aborted");
          error.name = "AbortError";
          reject(error);
        });
      }),
  }));

  const result = await generateGeminiText({
    apiKey: "test-key",
    prompt: "hi",
    fetchImpl,
    timeoutMs: 20,
  });
  expect(result).toEqual({ ok: false, reason: "timeout" });
});

test("uses global fetch when fetchImpl is omitted", async () => {
  const originalFetch = global.fetch;
  global.fetch = jest.fn(async () => successResponse("from-global"));
  try {
    const result = await generateGeminiText({
      apiKey: "test-key",
      prompt: "hi",
    });
    expect(result).toEqual({ ok: true, text: "from-global" });
    expect(global.fetch).toHaveBeenCalledTimes(1);
  } finally {
    global.fetch = originalFetch;
  }
});
