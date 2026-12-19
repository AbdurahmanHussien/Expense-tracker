import { getLocalDateString } from "./date";

function currentYearMonth(now) {
  return getLocalDateString(now).slice(0, 7);
}

function isActive(bill) {
  return Boolean(bill && bill.is_active);
}

function alreadyNotified(lastNotifiedMap, id) {
  if (!lastNotifiedMap) return false;
  if (Array.isArray(lastNotifiedMap)) {
    return lastNotifiedMap.some((notifiedId) => Number(notifiedId) === Number(id));
  }
  return Boolean(lastNotifiedMap[id] || lastNotifiedMap[String(id)]);
}

export function isBillPaidThisMonth(bill, now = new Date()) {
  return Boolean(bill && bill.last_paid_month && bill.last_paid_month === currentYearMonth(now));
}

export function shouldNotifyBill(bill, now = new Date()) {
  if (!isActive(bill)) return false;
  if (isBillPaidThisMonth(bill, now)) {
    return false;
  }

  const dueDay = Number(bill.due_day);
  const today = now.getDate();
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getDate();
  return dueDay === today || dueDay === tomorrow;
}

export function billsToNotify(bills, now = new Date(), lastNotifiedMap = {}) {
  return (bills || []).filter(
    (bill) => shouldNotifyBill(bill, now) && !alreadyNotified(lastNotifiedMap, bill.id),
  );
}
