import AsyncStorage from "@react-native-async-storage/async-storage";
import { generateGeminiText as defaultGenerateGeminiText } from "./gemini";
import {
  buildThingGroupPrompt,
  identicalThingGroups,
  parseThingGroups,
  uniqueDescriptions,
} from "./spendThings";

export function thingGroupsCacheKey(descriptions) {
  const unique = uniqueDescriptions(
    (descriptions || []).map((description) => ({
      type: "expense",
      description,
    }))
  );
  return `spendwise.thingGroups.${unique.join("\u0001")}`;
}

function fallbackResult(descriptions) {
  return {
    groups: identicalThingGroups(descriptions),
    source: "fallback",
  };
}

function readCachedGroups(raw, descriptions) {
  if (typeof raw !== "string" || raw.trim() === "") return null;
  try {
    const parsed = JSON.parse(raw);
    const groups = Array.isArray(parsed) ? parsed : parsed?.groups;
    return parseThingGroups(JSON.stringify({ groups }), descriptions);
  } catch {
    return null;
  }
}

export async function resolveThingGroups({
  transactions = [],
  apiKey = "",
  generateGeminiText = defaultGenerateGeminiText,
  storage = AsyncStorage,
} = {}) {
  const descriptions = uniqueDescriptions(transactions);
  if (descriptions.length === 0) {
    return { groups: [], source: "fallback" };
  }

  const cacheKey = thingGroupsCacheKey(descriptions);

  try {
    const cached = readCachedGroups(await storage.getItem(cacheKey), descriptions);
    if (cached) {
      return { groups: cached, source: "cache" };
    }
  } catch {
    // Cache read failures fall through to Gemini or identical grouping.
  }

  if (typeof apiKey !== "string" || apiKey.trim() === "") {
    return fallbackResult(descriptions);
  }

  try {
    const result = await generateGeminiText({
      apiKey: apiKey.trim(),
      prompt: buildThingGroupPrompt(descriptions),
    });
    if (!result?.ok || !result.text) {
      return fallbackResult(descriptions);
    }
    const groups = parseThingGroups(result.text, descriptions);
    if (!groups) {
      return fallbackResult(descriptions);
    }
    try {
      await storage.setItem(cacheKey, JSON.stringify(groups));
    } catch {
      // Ranking can still use the fresh groups if cache write fails.
    }
    return { groups, source: "gemini" };
  } catch {
    return fallbackResult(descriptions);
  }
}
