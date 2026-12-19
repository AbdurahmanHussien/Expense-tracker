const { categoryLabel } = require("../utils/categoryLabel");

const t = (key) => ({
  "categories.defaults.food": "أكل وشرب",
  "categories.defaults.transport": "مواصلات",
}[key] || key);

test("default food uses the translation", () => {
  expect(categoryLabel({ name: "Food & Dining", is_default: 1 }, t)).toBe("أكل وشرب");
});

test("custom category keeps the user name", () => {
  expect(categoryLabel({ name: "Gym", is_default: 0 }, t)).toBe("Gym");
});
