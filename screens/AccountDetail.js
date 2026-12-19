import { useContext, useMemo } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { LinearGradient } from "expo-linear-gradient";
import { useNavigation } from "@react-navigation/native";
import { AppContext } from "../store/app-context";
import { useTheme } from "../store/theme-context";
import { convertToEgp } from "../utils/currency";
import ExpensesOutput from "../components/ExpensesOutput/ExpensesOutput";

export default function AccountDetail({ route }) {
  const { accountId } = route.params;
  const { transactions, accounts, getAccountBalance, exchangeRate } = useContext(AppContext);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const navigation = useNavigation();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const account = accounts.find((a) => a.id === accountId);
  const currency = account?.currency || "EGP";
  const isUsd = currency === "USD";
  const balance = account ? getAccountBalance(accountId) : 0;
  const isPositive = balance >= 0;

  // All transactions for this account (both sides of a transfer)
  const accountTx = useMemo(
    () =>
      transactions.filter(
        (tx) =>
          tx.account_id === accountId ||
          tx.transfer_to_account_id === accountId
      ),
    [transactions, accountId]
  );

  // Per-month totals
  const monthlyStats = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const monthTx = accountTx.filter((tx) => tx.date >= startOfMonth);

    const income = monthTx
      .filter((tx) => tx.type === "income" && tx.account_id === accountId)
      .reduce((s, tx) => s + tx.amount, 0);

    const expenses = monthTx
      .filter((tx) => tx.type === "expense" && tx.account_id === accountId)
      .reduce((s, tx) => s + tx.amount, 0);

    const transfersIn = monthTx
      .filter(
        (tx) =>
          tx.type === "transfer" && tx.transfer_to_account_id === accountId
      )
      .reduce((s, tx) => s + (tx.received_amount ?? tx.amount), 0);

    const transfersOut = monthTx
      .filter(
        (tx) => tx.type === "transfer" && tx.account_id === accountId
      )
      .reduce((s, tx) => s + tx.amount, 0);

    return { income, expenses, transfersIn, transfersOut, count: monthTx.length };
  }, [accountTx, accountId]);

  const gradientColors = isUsd
    ? isDark
      ? [colors.transfer500, colors.accent600, colors.accent500]
      : [colors.accent600, colors.accent500, colors.transfer500]
    : isDark
    ? [colors.primary800, colors.primary500, colors.primary400]
    : [colors.primary700, colors.primary500, colors.primary400];

  if (!account) return null;

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero gradient */}
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.hero}
      >
        <View style={styles.heroDecor1} />
        <View style={styles.heroDecor2} />

        {/* Account icon + name */}
        <View style={styles.heroTop}>
          <View style={styles.heroIconWrap}>
            <Ionicons
              name={isUsd ? "card" : "wallet"}
              size={22}
              color="rgba(255,255,255,0.9)"
            />
          </View>
          <View style={styles.heroTitleArea}>
            <Text style={styles.heroName}>{account.name}</Text>
            <Text style={styles.heroCurrencyBadge}>
              {isUsd ? "🇺🇸 USD" : "🇪🇬 EGP"}
            </Text>
          </View>
          {/* Edit button */}
          <Pressable
            style={styles.editBtn}
            onPress={() => navigation.navigate("ManageAccount", { accountId })}
          >
            <Ionicons name="create-outline" size={18} color="rgba(255,255,255,0.85)" />
          </Pressable>
        </View>

        {/* Balance */}
        <Text style={styles.heroBalanceLabel}>{t("accounts.balance")}</Text>
        <Text style={[styles.heroBalance, { color: isPositive ? "#6EE7B7" : "#FCA5A5" }]}>
          {balance.toFixed(2)} {currency}
        </Text>
        {isUsd && exchangeRate && (
          <Text style={styles.heroEgpEquiv}>
            ≈ {convertToEgp(balance, "USD", exchangeRate).toFixed(0)} EGP
          </Text>
        )}

        {/* This-month stats */}
        <View style={styles.heroStats}>
          <View style={styles.heroStatItem}>
            <Ionicons name="arrow-down-circle-outline" size={14} color="#6EE7B7" />
            <Text style={styles.heroStatVal}>{monthlyStats.income.toFixed(0)}</Text>
            <Text style={styles.heroStatLbl}>{t("accountDetail.income")}</Text>
          </View>
          <View style={styles.heroStatDiv} />
          <View style={styles.heroStatItem}>
            <Ionicons name="arrow-up-circle-outline" size={14} color="#FCA5A5" />
            <Text style={styles.heroStatVal}>{monthlyStats.expenses.toFixed(0)}</Text>
            <Text style={styles.heroStatLbl}>{t("accountDetail.expenses")}</Text>
          </View>
          <View style={styles.heroStatDiv} />
          <View style={styles.heroStatItem}>
            <Ionicons name="swap-horizontal-outline" size={14} color="#FDE68A" />
            <Text style={styles.heroStatVal}>{accountTx.length}</Text>
            <Text style={styles.heroStatLbl}>{t("accountDetail.txTotal")}</Text>
          </View>
        </View>
      </LinearGradient>

      {/* Transfer summary (if any) */}
      {(monthlyStats.transfersIn > 0 || monthlyStats.transfersOut > 0) && (
        <View style={styles.transferCard}>
          <Text style={styles.transferTitle}>{t("accountDetail.transfersThisMonth")}</Text>
          <View style={styles.transferRow}>
            {monthlyStats.transfersIn > 0 && (
              <View style={styles.transferItem}>
                <View style={[styles.transferIcon, { backgroundColor: "#6EE7B722" }]}>
                  <Ionicons name="arrow-down" size={14} color="#059669" />
                </View>
                <View>
                  <Text style={styles.transferLabel}>{t("accountDetail.received")}</Text>
                  <Text style={[styles.transferAmt, { color: "#059669" }]}>
                    +{monthlyStats.transfersIn.toFixed(2)}
                  </Text>
                </View>
              </View>
            )}
            {monthlyStats.transfersOut > 0 && (
              <View style={styles.transferItem}>
                <View style={[styles.transferIcon, { backgroundColor: "#F8717122" }]}>
                  <Ionicons name="arrow-up" size={14} color="#DC2626" />
                </View>
                <View>
                  <Text style={styles.transferLabel}>{t("accountDetail.sent")}</Text>
                  <Text style={[styles.transferAmt, { color: "#DC2626" }]}>
                    -{monthlyStats.transfersOut.toFixed(2)}
                  </Text>
                </View>
              </View>
            )}
          </View>
        </View>
      )}

      {/* Transaction list */}
      <Text style={styles.listTitle}>{t("accountDetail.allTransactions")}</Text>
      <ExpensesOutput
        transactions={accountTx}
        periodName={account.name}
        fallbackText={t("accountDetail.noTx")}
      />

      <View style={{ height: 60 }} />
    </ScrollView>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.gray100 },
    content: { paddingBottom: 40 },

    // Hero
    hero: {
      margin: 16,
      borderRadius: 26,
      padding: 24,
      overflow: "hidden",
      elevation: 10,
      shadowColor: colors.primary500,
      shadowRadius: 20,
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.3,
    },
    heroDecor1: {
      position: "absolute", top: -40, right: -40,
      width: 130, height: 130, borderRadius: 65,
      backgroundColor: "rgba(255,255,255,0.06)",
    },
    heroDecor2: {
      position: "absolute", bottom: -20, left: -20,
      width: 80, height: 80, borderRadius: 40,
      backgroundColor: "rgba(255,255,255,0.04)",
    },
    heroTop: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 20 },
    heroIconWrap: {
      width: 44, height: 44, borderRadius: 14,
      backgroundColor: "rgba(255,255,255,0.15)",
      justifyContent: "center", alignItems: "center",
    },
    heroTitleArea: { flex: 1 },
    heroName: { fontSize: 18, fontWeight: "800", color: "#FFF", letterSpacing: -0.3 },
    heroCurrencyBadge: {
      fontSize: 12, color: "rgba(255,255,255,0.65)", fontWeight: "600", marginTop: 2,
    },
    editBtn: {
      width: 36, height: 36, borderRadius: 10,
      backgroundColor: "rgba(255,255,255,0.15)",
      justifyContent: "center", alignItems: "center",
    },
    heroBalanceLabel: {
      fontSize: 11, fontWeight: "700",
      color: "rgba(255,255,255,0.55)",
      textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 4,
    },
    heroBalance: { fontSize: 36, fontWeight: "900", letterSpacing: -0.5, marginBottom: 2 },
    heroEgpEquiv: { fontSize: 12, color: "rgba(255,255,255,0.55)", fontWeight: "500", marginBottom: 18 },
    heroStats: {
      flexDirection: "row",
      backgroundColor: "rgba(0,0,0,0.15)",
      borderRadius: 16, padding: 14, marginTop: 14,
    },
    heroStatItem: { flex: 1, alignItems: "center", gap: 3 },
    heroStatVal: { fontSize: 16, fontWeight: "900", color: "#FFF" },
    heroStatLbl: {
      fontSize: 9, fontWeight: "600",
      color: "rgba(255,255,255,0.5)",
      textTransform: "uppercase", letterSpacing: 0.5,
    },
    heroStatDiv: { width: 1, backgroundColor: "rgba(255,255,255,0.15)" },

    // Transfer card
    transferCard: {
      marginHorizontal: 16, marginBottom: 12,
      backgroundColor: colors.surface, borderRadius: 18, padding: 16,
      borderWidth: 1, borderColor: colors.border,
    },
    transferTitle: {
      fontSize: 11, fontWeight: "800",
      color: colors.gray500,
      textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 12,
    },
    transferRow: { flexDirection: "row", gap: 12 },
    transferItem: { flex: 1, flexDirection: "row", alignItems: "center", gap: 10 },
    transferIcon: {
      width: 32, height: 32, borderRadius: 10,
      justifyContent: "center", alignItems: "center",
    },
    transferLabel: { fontSize: 11, color: colors.gray500, fontWeight: "500" },
    transferAmt: { fontSize: 15, fontWeight: "800" },

    // List
    listTitle: {
      fontSize: 12, fontWeight: "800",
      color: colors.gray500,
      textTransform: "uppercase", letterSpacing: 0.8,
      paddingHorizontal: 20, marginBottom: 4,
    },
  });
