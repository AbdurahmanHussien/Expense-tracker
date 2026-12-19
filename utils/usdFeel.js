import { getLocalDateString, parseLocalDate } from "./date";

function isPositiveRate(rate) {
  return typeof rate === "number" && Number.isFinite(rate) && rate > 0;
}

function asDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return parseLocalDate(value.slice(0, 10));
  }
  return new Date(value);
}

function accountCurrency(accounts, accountId) {
  const account = (accounts || []).find((item) => item.id === accountId);
  return account?.currency || "EGP";
}

function inLocalMonth(date, now) {
  return getLocalDateString(asDate(date)).slice(0, 7) === getLocalDateString(now).slice(0, 7);
}

export function egpToUsd(egpAmount, rate) {
  if (!isPositiveRate(rate)) return null;
  const amount = Number(egpAmount);
  if (!Number.isFinite(amount)) return null;
  return amount / rate;
}

export function usdEquivalentLabel(egpAmount, rate) {
  const usd = egpToUsd(egpAmount, rate);
  if (usd == null) return null;
  return `$${usd.toFixed(2)}`;
}

export function usdToEgpReceived(usdAmount, rate) {
  if (!isPositiveRate(rate)) return null;
  const amount = Number(usdAmount);
  if (!Number.isFinite(amount) || amount <= 0) return null;
  return amount * rate;
}

export function buildUsdMonthSummary({
  transactions,
  accounts,
  exchangeRate,
  walletLinkedTxIds,
  now = new Date(),
}) {
  const monthNow = asDate(now);
  const linked = walletLinkedTxIds || new Set();
  let usdIncome = 0;
  let usdConverted = 0;
  let egpSpent = 0;

  for (const tx of transactions || []) {
    if (!tx || !inLocalMonth(tx.date, monthNow)) continue;

    if (tx.type === "income" && accountCurrency(accounts, tx.account_id) === "USD") {
      usdIncome += Number(tx.amount) || 0;
      continue;
    }

    if (
      tx.type === "transfer" &&
      accountCurrency(accounts, tx.account_id) === "USD" &&
      accountCurrency(accounts, tx.transfer_to_account_id) === "EGP"
    ) {
      usdConverted += Number(tx.amount) || 0;
      continue;
    }

    if (
      tx.type === "expense" &&
      accountCurrency(accounts, tx.account_id) === "EGP" &&
      !linked.has(tx.id)
    ) {
      egpSpent += Number(tx.amount) || 0;
    }
  }

  return {
    usdIncome,
    usdConverted,
    egpSpent,
    usdSpent: egpToUsd(egpSpent, exchangeRate),
  };
}

export function findUsdEgpAccounts(accounts) {
  const usdAccounts = (accounts || []).filter((account) => (account.currency || "EGP") === "USD");
  const egpAccounts = (accounts || []).filter((account) => (account.currency || "EGP") === "EGP");
  if (usdAccounts.length !== 1 || egpAccounts.length !== 1) return null;
  return { usdAccount: usdAccounts[0], egpAccount: egpAccounts[0] };
}

export function transferDescription(language) {
  return String(language || "").toLowerCase().startsWith("ar") ? "دولار → مصري" : "USD → EGP";
}

export function canSaveUsdToEgpTransfer({ accounts, exchangeRate }) {
  return Boolean(findUsdEgpAccounts(accounts) && isPositiveRate(exchangeRate));
}

export const MID_MONTH_ALERT_KEY = "spendwise.usdFeelAlertMonth";

export function midMonthAlertMonthKey(now) {
  return getLocalDateString(asDate(now)).slice(0, 7);
}

function daysInMonth(year, monthIndex) {
  return new Date(year, monthIndex + 1, 0).getDate();
}

function transactionsThroughDay(transactions, year, monthIndex, day) {
  return (transactions || []).filter((tx) => {
    const date = asDate(tx.date);
    return (
      date.getFullYear() === year &&
      date.getMonth() === monthIndex &&
      date.getDate() <= day
    );
  });
}

export function compareMidMonth({
  transactions,
  accounts,
  exchangeRate,
  walletLinkedTxIds,
  now = new Date(),
}) {
  const current = asDate(now);
  const day = current.getDate();
  const thisYear = current.getFullYear();
  const thisMonth = current.getMonth();
  const lastMonthDate = new Date(thisYear, thisMonth - 1, 1);
  const lastYear = lastMonthDate.getFullYear();
  const lastMonth = lastMonthDate.getMonth();
  const lastDay = Math.min(day, daysInMonth(lastYear, lastMonth));

  const thisSummary = buildUsdMonthSummary({
    transactions: transactionsThroughDay(transactions, thisYear, thisMonth, day),
    accounts,
    exchangeRate,
    walletLinkedTxIds,
    now: current,
  });
  const lastSummary = buildUsdMonthSummary({
    transactions: transactionsThroughDay(transactions, lastYear, lastMonth, lastDay),
    accounts,
    exchangeRate,
    walletLinkedTxIds,
    now: lastMonthDate,
  });

  const thisConverted = thisSummary.usdConverted;
  const lastConverted = lastSummary.usdConverted;
  const thisSpentUsd = thisSummary.usdSpent;
  const lastSpentUsd = lastSummary.usdSpent;
  const lastHasData = lastConverted > 0 || lastSummary.egpSpent > 0;
  const convertedAhead = thisConverted > lastConverted;
  const spentAhead =
    thisSpentUsd != null && lastSpentUsd != null && thisSpentUsd > lastSpentUsd;

  return {
    shouldAlert: lastHasData && (convertedAhead || spentAhead),
    convertedAhead,
    spentAhead,
    thisConverted,
    lastConverted,
    thisSpentUsd,
    lastSpentUsd,
  };
}

export function shouldSendMidMonthAlert({ now, lastNotifiedMonth, comparison }) {
  const current = asDate(now);
  if (current.getDate() < 15) return false;
  if (!comparison?.shouldAlert) return false;
  return lastNotifiedMonth !== midMonthAlertMonthKey(current);
}
