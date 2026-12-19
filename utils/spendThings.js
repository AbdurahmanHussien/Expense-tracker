import { txAmountInEgp } from "./money";

export const TOP_THINGS_LIMIT = 5;

export function normalizeDescription(value) {
  return String(value ?? "").trim();
}

export function uniqueDescriptions(transactions) {
  const seen = new Set();
  for (const tx of transactions || []) {
    if (!tx || tx.type !== "expense") continue;
    const description = normalizeDescription(tx.description);
    if (!description) continue;
    seen.add(description);
  }
  return [...seen].sort();
}

export function identicalThingGroups(descriptions) {
  const unique = [
    ...new Set(
      (descriptions || [])
        .map((item) => normalizeDescription(item))
        .filter(Boolean)
    ),
  ].sort();
  return unique.map((name) => ({ name, descriptions: [name] }));
}

function groupNameForDescription(description, groups) {
  for (const group of groups || []) {
    const members = (group.descriptions || []).map((item) =>
      normalizeDescription(item)
    );
    if (members.includes(description)) {
      return normalizeDescription(group.name) || description;
    }
  }
  return description;
}

export function rankSpendThings({
  transactions = [],
  groups = [],
  accounts = [],
  exchangeRate = null,
  limit = TOP_THINGS_LIMIT,
} = {}) {
  const totals = {};

  for (const tx of transactions || []) {
    if (!tx || tx.type !== "expense") continue;
    const description = normalizeDescription(tx.description);
    if (!description) continue;
    const amountEgp = txAmountInEgp(tx, accounts, exchangeRate);
    if (amountEgp == null) continue;
    const name = groupNameForDescription(description, groups);
    totals[name] = (totals[name] || 0) + amountEgp;
  }

  return Object.keys(totals)
    .map((name) => ({ name, amount: totals[name] }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name))
    .slice(0, limit);
}

export function buildThingGroupPrompt(descriptions) {
  const list = uniqueDescriptions(
    (descriptions || []).map((description) => ({
      type: "expense",
      description,
    }))
  );
  return [
    "Group these expense descriptions.",
    "Return JSON only, with this shape:",
    '{ "groups": [ { "name": string, "descriptions": string[] } ] }',
    "Rules:",
    "- Same place or item with different wording is one group.",
    "- A general note stays separate from a named place.",
    "- Do not invent descriptions that were not sent.",
    "- Every sent description must appear in exactly one group.",
    "- Display names stay in the owner's language and wording.",
    "Descriptions:",
    JSON.stringify(list),
  ].join("\n");
}

function stripMarkdownFences(text) {
  const raw = String(text || "").trim();
  const fenced = raw.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  return fenced ? fenced[1].trim() : raw;
}

export function parseThingGroups(text, descriptions) {
  const expected = uniqueDescriptions(
    (descriptions || []).map((description) => ({
      type: "expense",
      description,
    }))
  );
  let payload;
  try {
    payload = JSON.parse(stripMarkdownFences(text));
  } catch {
    return null;
  }
  if (!payload || !Array.isArray(payload.groups)) return null;

  const seen = new Set();
  const groups = [];

  for (const group of payload.groups) {
    if (!group || !Array.isArray(group.descriptions)) return null;
    const members = [];
    for (const item of group.descriptions) {
      const description = normalizeDescription(item);
      if (!description || !expected.includes(description) || seen.has(description)) {
        return null;
      }
      seen.add(description);
      members.push(description);
    }
    if (members.length === 0) return null;
    const name = normalizeDescription(group.name) || members[0];
    groups.push({ name, descriptions: members });
  }

  if (seen.size !== expected.length) return null;
  return groups;
}
