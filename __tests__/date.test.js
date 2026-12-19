const {
  getLocalDateString,
  parseLocalDate,
  getFormattedDate,
  transactionDayKey,
} = require("../utils/date");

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

test("parseLocalDate plus list grouping stays on the local calendar day", () => {
  const stored = parseLocalDate("2026-12-20");
  expect(transactionDayKey(stored)).toBe("2026-12-20");
  expect(getLocalDateString(stored)).toBe("2026-12-20");
});

test("UTC+2 ISO grouping slips a local-midnight date, local grouping does not", () => {
  const stored = parseLocalDate("2026-12-20");
  expect(transactionDayKey(stored)).toBe("2026-12-20");
  if (stored.getTimezoneOffset() === -120) {
    expect(stored.toISOString().slice(0, 10)).toBe("2026-12-19");
  }
});
