const DEFAULT_NAME_TO_KEY = {
  "Food & Dining": "food",
  Transport: "transport",
  Shopping: "shopping",
  "Bills & Utilities": "bills",
  Entertainment: "entertainment",
  Health: "health",
  Education: "education",
  Other: "other",
};

export function categoryLabel(category, t) {
  if (!category) return "";
  if (category.is_default) {
    const key = DEFAULT_NAME_TO_KEY[category.name];
    if (key) return t(`categories.defaults.${key}`);
  }
  return category.name || "";
}
