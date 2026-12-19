const {
  TOP_THINGS_LIMIT,
  uniqueDescriptions,
  identicalThingGroups,
  rankSpendThings,
  buildThingGroupPrompt,
  parseThingGroups,
} = require("../utils/spendThings");

const accounts = [{ id: 1, currency: "EGP" }, { id: 2, currency: "USD" }];

test("top things limit is 5", () => {
  expect(TOP_THINGS_LIMIT).toBe(5);
});

test("unique descriptions trim, drop blanks, and sort", () => {
  expect(
    uniqueDescriptions([
      { type: "expense", description: "  عرفة  " },
      { type: "income", description: "salary" },
      { type: "expense", description: "اكل" },
      { type: "expense", description: "عرفة" },
      { type: "expense", description: "   " },
    ])
  ).toEqual(["اكل", "عرفة"]);
});

test("identical fallback keeps credit, Vodafone Red, هدية, and لبس separate", () => {
  expect(
    identicalThingGroups(["credit", "Vodafone Red", "هدية", "لبس", "credit"])
  ).toEqual([
    { name: "Vodafone Red", descriptions: ["Vodafone Red"] },
    { name: "credit", descriptions: ["credit"] },
    { name: "لبس", descriptions: ["لبس"] },
    { name: "هدية", descriptions: ["هدية"] },
  ]);
});

test("grouped Arafa notes add locally and اكل stays separate", () => {
  const ranked = rankSpendThings({
    transactions: [
      { type: "expense", description: "عرفة", amount: 50, account_id: 1 },
      { type: "expense", description: "طلبات من عرفة", amount: 70, account_id: 1 },
      { type: "expense", description: "اكل", amount: 40, account_id: 1 },
    ],
    groups: [
      { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
      { name: "اكل", descriptions: ["اكل"] },
    ],
    accounts,
    exchangeRate: null,
    limit: 5,
  });

  expect(ranked).toEqual([
    { name: "عرفة", amount: 120 },
    { name: "اكل", amount: 40 },
  ]);
});

test("USD without a rate is skipped", () => {
  const ranked = rankSpendThings({
    transactions: [
      { type: "expense", description: "credit", amount: 10, account_id: 2 },
      { type: "expense", description: "credit", amount: 20, account_id: 1 },
    ],
    groups: [{ name: "credit", descriptions: ["credit"] }],
    accounts,
    exchangeRate: null,
    limit: 5,
  });

  expect(ranked).toEqual([{ name: "credit", amount: 20 }]);
});

test("prompt sends descriptions only and states the grouping rules", () => {
  const prompt = buildThingGroupPrompt(["عرفة", "طلبات من عرفة", "اكل"]);
  expect(prompt).toContain("عرفة");
  expect(prompt).toContain("طلبات من عرفة");
  expect(prompt).toContain("اكل");
  expect(prompt).toMatch(/same place or item/i);
  expect(prompt).toMatch(/general note/i);
  expect(prompt).not.toMatch(/amount/i);
});

test("parses fenced JSON and keeps Arafa together", () => {
  const text = "```json\n" + JSON.stringify({
    groups: [
      { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
      { name: "اكل", descriptions: ["اكل"] },
    ],
  }) + "\n```";

  expect(parseThingGroups(text, ["اكل", "عرفة", "طلبات من عرفة"])).toEqual([
    { name: "عرفة", descriptions: ["عرفة", "طلبات من عرفة"] },
    { name: "اكل", descriptions: ["اكل"] },
  ]);
});

test("returns null when a description is missing or duplicated across groups", () => {
  expect(
    parseThingGroups(
      JSON.stringify({
        groups: [{ name: "عرفة", descriptions: ["عرفة"] }],
      }),
      ["عرفة", "اكل"]
    )
  ).toBeNull();

  expect(
    parseThingGroups(
      JSON.stringify({
        groups: [
          { name: "عرفة", descriptions: ["عرفة", "اكل"] },
          { name: "اكل", descriptions: ["اكل"] },
        ],
      }),
      ["عرفة", "اكل"]
    )
  ).toBeNull();
});
