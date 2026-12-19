import { useContext, useEffect } from "react";
import { Platform } from "react-native";
import { useTranslation } from "react-i18next";
import { AppContext } from "../store/app-context";
import { CURRENCY_SYMBOLS } from "../utils/currency";
import { amountFromEgp, amountInEgp, resolveDisplayCurrency } from "../utils/money";
import { syncAndroidHomeWidget } from "../utils/androidWidget";

/**
 * Keeps the Android home screen widget in sync with total balance (dev / prebuild builds only).
 */
export default function AndroidWidgetSync() {
  const { accounts, transactions, getAccountBalance, exchangeRate } = useContext(AppContext);
  const { i18n } = useTranslation();

  useEffect(() => {
    if (Platform.OS !== "android") return;

    let total = 0;
    accounts.forEach((acc) => {
      const converted = amountInEgp(
        getAccountBalance(acc.id),
        acc.currency || "EGP",
        exchangeRate
      );
      if (converted == null) return;
      total += converted;
    });

    const displayCurrency = resolveDisplayCurrency(accounts, exchangeRate);
    const shownTotal = amountFromEgp(total, displayCurrency, exchangeRate) ?? 0;
    const sym = CURRENCY_SYMBOLS[displayCurrency] || displayCurrency;

    const balanceText = `${shownTotal.toFixed(2)} ${sym}`;
    const sub =
      accounts.length > 0
        ? i18n.t("widget.accountsLine", { count: accounts.length })
        : "";

    syncAndroidHomeWidget(balanceText, sub);
  }, [accounts, transactions, getAccountBalance, exchangeRate, i18n]);

  return null;
}
