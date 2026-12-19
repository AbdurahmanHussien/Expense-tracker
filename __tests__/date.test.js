const { getLocalDateString, parseLocalDate, getFormattedDate } = require("../utils/date");

test("00:30 local stays on the local calendar day", () => {
  const d = new Date(2026, 11, 20, 0, 30, 0);
  expect(getLocalDateString(d)).toBe("2026-12-20");
  expect(getFormattedDate(d)).toBe("2026-12-20");
});

test("parseLocalDate keeps the stored day", () => {
  const d = parseLocalDate("2026-12-20");
  expect(d.getFullYear()).toBe(2026);
  expect(d.getMonth()).toBe(11);
  expect(d.getDate()).toBe(20);
  expect(d.getHours()).toBe(0);
  expect(d.getMinutes()).toBe(0);
  expect(d.getSeconds()).toBe(0);
  expect(d.getMilliseconds()).toBe(0);
});
