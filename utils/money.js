export function amountInEgp(amount, currency, rate) {
  if (currency === "EGP") return amount;
  if (currency === "USD" && rate) return amount * rate;
  return null;
}

export function txAmountInEgp(tx, accounts, rate) {
  const account = accounts.find((item) => item.id === tx.account_id);
  const currency = account?.currency || "EGP";
  return amountInEgp(tx.amount, currency, rate);
}

export function sumTxInEgp(transactions, accounts, rate) {
  let total = 0;
  let skippedUsd = false;

  for (const tx of transactions) {
    const converted = txAmountInEgp(tx, accounts, rate);
    if (converted == null) {
      skippedUsd = true;
    } else {
      total += converted;
    }
  }

  return { total, skippedUsd };
}

export function spendTotalsSkippedUsd(transactions, accounts, rate) {
  const expenses = (transactions || []).filter(
    (tx) => tx && (tx.type == null || tx.type === "expense"),
  );
  return sumTxInEgp(expenses, accounts, rate).skippedUsd;
}

export function resolveDisplayCurrency(accounts, rate) {
  const currencies = [
    ...new Set((accounts || []).map((account) => account.currency || "EGP")),
  ];
  if (currencies.length === 1 && currencies[0] === "USD" && rate) {
    return "USD";
  }
  return "EGP";
}

export function amountFromEgp(egpAmount, displayCurrency, rate) {
  if (egpAmount == null) return null;
  if (displayCurrency === "USD") {
    if (!rate) return null;
    return egpAmount / rate;
  }
  return egpAmount;
}
