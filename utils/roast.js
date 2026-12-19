import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateGeminiText } from "./gemini";
import { pickStrongestSignal, spendAlertFallbackCopy } from "./spendSignals";

export const GEMINI_API_KEY_STORAGE = "spendwise.geminiApiKey";
export const AI_ROAST_ENABLED_STORAGE = "spendwise.aiRoastEnabled";

const SUMMARY_FIELDS = [
  "language",
  "amountEgp",
  "category",
  "description",
  "todayTotal",
  "avgDaily",
  "ratio",
  "categoryMonthTotal",
  "categoryUsual",
  "budgetLimit",
  "budgetSpent",
  "budgetRemaining",
  "signals",
];

function copySignals(signals) {
  if (!Array.isArray(signals)) return signals;
  return signals.map((signal) =>
    signal && typeof signal === "object" ? { ...signal } : signal
  );
}

function normalizeSignals(signals) {
  if (!Array.isArray(signals)) return [];
  return signals
    .map((signal) => {
      if (typeof signal === "string") return { id: signal };
      if (signal && typeof signal === "object" && signal.id) return signal;
      return null;
    })
    .filter(Boolean);
}

function fallbackCopy(summary, t, largeRatio) {
  const strongest = pickStrongestSignal(normalizeSignals(summary?.signals));
  return spendAlertFallbackCopy(strongest, t, {
    dailyAnomaly: { ratio: summary?.ratio },
    largeAnomaly: { ratio: largeRatio },
    category: summary?.category,
  });
}

function extractJsonText(text) {
  if (typeof text !== "string") return null;
  const trimmed = text.trim();
  if (!trimmed) return null;

  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) return fenced[1].trim();
  return trimmed;
}

function readRoastFields(parsed) {
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  if (typeof parsed.title !== "string" || typeof parsed.body !== "string") return null;

  const title = parsed.title.trim();
  const body = parsed.body.trim();
  if (!title || !body) return null;
  return { title, body };
}

export function buildRoastSummary(input = {}) {
  const summary = {};
  for (const field of SUMMARY_FIELDS) {
    if (input[field] === undefined) continue;
    summary[field] = field === "signals" ? copySignals(input[field]) : input[field];
  }
  return summary;
}

export function buildRoastPrompt(summary = {}) {
  const language = summary.language || "en";
  return [
    "You write SpendWise spending alerts.",
    'Reply with JSON only: { "title": "...", "body": "..." }.',
    "Tone: funny, sharp, SAY-like. Never cruel about identity.",
    "Use the real numbers from the summary.",
    "If spend is high, tell the user to stop or slow down.",
    "Title max 40 characters. Body max 140 characters.",
    `Write the title and body in this language: ${language}.`,
    language === "ar"
      ? "Arabic should sound natural, including Egyptian Arabic."
      : "Keep the wording natural for that language.",
    "Summary:",
    JSON.stringify(buildRoastSummary(summary)),
  ].join("\n");
}

export function parseRoastResponse(text) {
  const jsonText = extractJsonText(text);
  if (!jsonText) return null;

  try {
    return readRoastFields(JSON.parse(jsonText));
  } catch {
    return null;
  }
}

function hasApiKey(apiKey) {
  return typeof apiKey === "string" && apiKey.trim() !== "";
}

export async function getAiCoachSettings() {
  try {
    const storedKey = await AsyncStorage.getItem(GEMINI_API_KEY_STORAGE);
    const apiKey = hasApiKey(storedKey) ? storedKey.trim() : "";
    if (!apiKey) {
      return { apiKey: "", enabled: false };
    }

    const storedEnabled = await AsyncStorage.getItem(AI_ROAST_ENABLED_STORAGE);
    const enabled = storedEnabled == null ? true : storedEnabled === "true";
    return { apiKey, enabled };
  } catch {
    return { apiKey: "", enabled: false };
  }
}

export async function saveGeminiApiKey(apiKey) {
  const trimmed = typeof apiKey === "string" ? apiKey.trim() : "";
  if (!trimmed) {
    await AsyncStorage.removeItem(GEMINI_API_KEY_STORAGE);
    await AsyncStorage.setItem(AI_ROAST_ENABLED_STORAGE, "false");
    return;
  }

  const previousKey = await AsyncStorage.getItem(GEMINI_API_KEY_STORAGE);
  await AsyncStorage.setItem(GEMINI_API_KEY_STORAGE, trimmed);

  const storedEnabled = await AsyncStorage.getItem(AI_ROAST_ENABLED_STORAGE);
  if (!hasApiKey(previousKey) || storedEnabled == null) {
    await AsyncStorage.setItem(AI_ROAST_ENABLED_STORAGE, "true");
  }
}

export async function setAiRoastEnabled(enabled) {
  const settings = await getAiCoachSettings();
  if (!settings.apiKey) {
    await AsyncStorage.setItem(AI_ROAST_ENABLED_STORAGE, "false");
    return;
  }
  await AsyncStorage.setItem(AI_ROAST_ENABLED_STORAGE, enabled ? "true" : "false");
}

export async function composeSpendNotification({
  summary,
  apiKey,
  enabled = true,
  totalsComplete = true,
  t,
  generate = generateGeminiText,
  largeRatio,
} = {}) {
  const fallback = () => ({
    ...fallbackCopy(summary, t, largeRatio),
    source: "fallback",
  });

  if (enabled === false || totalsComplete === false || !hasApiKey(apiKey)) {
    return fallback();
  }

  try {
    const prompt = buildRoastPrompt(summary || {});
    const result = await generate({ apiKey, prompt });
    if (!result?.ok) return fallback();

    const parsed = parseRoastResponse(result.text);
    if (!parsed) return fallback();

    return { title: parsed.title, body: parsed.body, source: "ai" };
  } catch {
    return fallback();
  }
}
