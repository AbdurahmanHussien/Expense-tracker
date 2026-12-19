import { generateGeminiText } from "./gemini";
import { pickStrongestSignal, spendAlertFallbackCopy } from "./spendSignals";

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

export async function composeSpendNotification({
  summary,
  apiKey,
  t,
  generate = generateGeminiText,
  largeRatio,
} = {}) {
  const fallback = () => ({
    ...fallbackCopy(summary, t, largeRatio),
    source: "fallback",
  });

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
