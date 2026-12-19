const { shouldNotifyBill, billsToNotify, isBillPaidThisMonth } = require("../utils/bills");

test("due today notifies when unpaid", () => {
  expect(shouldNotifyBill(
    { due_day: 20, is_active: 1, last_paid_month: null },
    new Date(2026, 11, 20),
  )).toBe(true);
});

test("due tomorrow notifies when unpaid", () => {
  expect(shouldNotifyBill(
    { due_day: 21, is_active: 1, last_paid_month: null },
    new Date(2026, 11, 20),
  )).toBe(true);
});

test("Mark Paid silences the bill for the rest of the month", () => {
  expect(shouldNotifyBill(
    { due_day: 20, is_active: 1, last_paid_month: "2026-12" },
    new Date(2026, 11, 20),
  )).toBe(false);
});

test("inactive bills do not notify", () => {
  expect(shouldNotifyBill(
    { due_day: 20, is_active: 0, last_paid_month: null },
    new Date(2026, 11, 20),
  )).toBe(false);
});

test("due tomorrow wraps from the last day of the month to day 1", () => {
  expect(shouldNotifyBill(
    { due_day: 1, is_active: 1, last_paid_month: null },
    new Date(2026, 11, 31),
  )).toBe(true);
});

test("due in two days does not notify", () => {
  expect(shouldNotifyBill(
    { due_day: 22, is_active: 1, last_paid_month: null },
    new Date(2026, 11, 20),
  )).toBe(false);
});

test("a bill paid last month still notifies this month", () => {
  expect(shouldNotifyBill(
    { due_day: 20, is_active: 1, last_paid_month: "2026-11" },
    new Date(2026, 11, 20),
  )).toBe(true);
});

test("Mark Paid is treated as paid for the current local month", () => {
  expect(
    isBillPaidThisMonth(
      { last_paid_month: "2026-12" },
      new Date(2026, 11, 20),
    ),
  ).toBe(true);
  expect(
    isBillPaidThisMonth(
      { last_paid_month: "2026-11" },
      new Date(2026, 11, 20),
    ),
  ).toBe(false);
  expect(
    isBillPaidThisMonth(
      { last_paid_month: null },
      new Date(2026, 11, 20),
    ),
  ).toBe(false);
});

test("billsToNotify skips ids already pushed today", () => {
  const bills = [
    { id: 1, due_day: 20, is_active: 1, last_paid_month: null },
    { id: 2, due_day: 21, is_active: 1, last_paid_month: null },
    { id: 3, due_day: 20, is_active: 1, last_paid_month: "2026-12" },
  ];
  expect(
    billsToNotify(bills, new Date(2026, 11, 20), { 1: true }).map((bill) => bill.id),
  ).toEqual([2]);
});
