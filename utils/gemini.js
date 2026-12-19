export const GEMINI_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_TIMEOUT_MS = 8000;

const GEMINI_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;

function readCandidateText(payload) {
  const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (typeof text !== "string" || text.trim() === "") return null;
  return text;
}

export async function generateGeminiText({
  apiKey,
  prompt,
  fetchImpl,
  timeoutMs = GEMINI_TIMEOUT_MS,
} = {}) {
  if (typeof apiKey !== "string" || apiKey.trim() === "") {
    return { ok: false, reason: "no_key" };
  }

  const fetchFn = fetchImpl || globalThis.fetch;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetchFn(GEMINI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      return { ok: false, reason: "quota" };
    }
    if (!response.ok) {
      return { ok: false, reason: "http" };
    }

    let payload;
    try {
      payload = await response.json();
    } catch (error) {
      if (error?.name === "AbortError" || controller.signal.aborted) {
        return { ok: false, reason: "timeout" };
      }
      return { ok: false, reason: "http" };
    }

    const text = readCandidateText(payload);
    if (text == null) {
      return { ok: false, reason: "empty" };
    }
    return { ok: true, text };
  } catch (error) {
    if (error?.name === "AbortError" || controller.signal.aborted) {
      return { ok: false, reason: "timeout" };
    }
    return { ok: false, reason: "http" };
  } finally {
    clearTimeout(timer);
  }
}
