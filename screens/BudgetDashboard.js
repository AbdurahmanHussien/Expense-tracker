import { useContext, useMemo, useState } from "react";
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
import { txAmountInEgp } from "../utils/money";
import { categoryLabel } from "../utils/categoryLabel";

function BudgetProgressBar({ pct, color, overBudget }) {
  const fillPct = Math.min(pct, 100);
  return (
    <View style={{ height: 8, backgroundColor: color + "22", borderRadius: 4, overflow: "hidden", marginTop: 10 }}>
      <View
        style={{
          width: `${fillPct}%`,
          height: 8,
          borderRadius: 4,
          backgroundColor: overBudget ? "#EF4444" : pct > 75 ? "#F59E0B" : color,
        }}
      />
    </View>
  );
}

export default function BudgetDashboard() {
  const { transactions, categories, budgets, accounts, exchangeRate, walletLinkedTxIds } = useContext(AppContext);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const navigation = useNavigation();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const [showAll, setShowAll] = useState(false);

  const gradientColors = isDark
    ? ["#065F46", "#059669", "#34D399"]
    : ["#065F46", "#059669", "#10B981"];

  const accCurrencyMap = useMemo(() => {
    const m = {};
    accounts.forEach((a) => { m[a.id] = a.currency || "EGP"; });
    return m;
  }, [accounts]);

  // Current month transactions (expenses only, no wallet noise)
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

  const thisMonthExpenses = useMemo(() =>
    transactions.filter(
      (tx) => tx.type === "expense" && tx.date >= startOfMonth && !walletLinkedTxIds.has(tx.id)
    ),
    [transactions, walletLinkedTxIds]
  );

  const toEgp = (tx) => {
    const amount = txAmountInEgp(tx, accounts, exchangeRate);
    return amount == null ? 0 : amount;
  };

  // Build budget rows — categories with a budget
  const budgetRows = useMemo(() => {
    return budgets
      .map((b) => {
        const cat = categories.find((c) => c.id === b.category_id);
        if (!cat) return null;
        const spent = thisMonthExpenses
          .filter((tx) => tx.category_id === b.category_id)
          .reduce((sum, tx) => sum + toEgp(tx), 0);
        const pct = b.monthly_limit > 0 ? (spent / b.monthly_limit) * 100 : 0;
        const remaining = Math.max(0, b.monthly_limit - spent);
        const overBudget = spent > b.monthly_limit;
        return { budget: b, cat, spent, pct, remaining, overBudget };
      })
      .filter(Boolean)
      .sort((a, b) => b.pct - a.pct); // worst first
  }, [budgets, categories, thisMonthExpenses]);

  // Categories WITHOUT a budget
  const unbudgetedCats = useMemo(() => {
    const budgetedIds = new Set(budgets.map((b) => b.category_id));
    return categories.filter((c) => !budgetedIds.has(c.id));
  }, [categories, budgets]);

  // Summary totals
  const totalBudgeted = budgets.reduce((s, b) => s + b.monthly_limit, 0);
  const totalSpent = budgetRows.reduce((s, r) => s + r.spent, 0);
  const overCount = budgetRows.filter((r) => r.overBudget).length;
  const safeCount = budgetRows.filter((r) => r.pct < 75).length;
  const overallPct = totalBudgeted > 0 ? (totalSpent / totalBudgeted) * 100 : 0;
  const overallOk = overallPct <= 75;
  const overallWarn = overallPct > 75 && overallPct <= 100;

  const monthName = now.toLocaleString("default", { month: "long", year: "numeric" });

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
        <Text style={styles.heroMonth}>{monthName}</Text>
        <Text style={styles.heroLabel}>{t("budget.totalBudgeted")}</Text>
        <Text style={styles.heroAmount}>{totalBudgeted.toFixed(0)} {t("accounts.egp")}</Text>

        {/* Overall progress */}
        <View style={styles.heroBarWrap}>
          <View style={styles.heroBarTrack}>
            <View
              style={[
                styles.heroBarFill,
                {
                  width: `${Math.min(overallPct, 100)}%`,
                  backgroundColor: overCount > 0
                    ? "#FCA5A5"
                    : overallWarn ? "#FDE68A" : "#6EE7B7",
                },
              ]}
            />
          </View>
          <Text style={styles.heroBarLabel}>
            {totalSpent.toFixed(0)} / {totalBudgeted.toFixed(0)} ({overallPct.toFixed(0)}%)
          </Text>
        </View>

        {/* Stats row */}
        <View style={styles.heroStats}>
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatVal}>{budgetRows.length}</Text>
            <Text style={styles.heroStatLbl}>{t("budget.categories")}</Text>
          </View>
          <View style={styles.heroStatDiv} />
          <View style={styles.heroStatItem}>
            <Text style={[styles.heroStatVal, overCount > 0 && { color: "#FCA5A5" }]}>
              {overCount}
            </Text>
            <Text style={styles.heroStatLbl}>{t("budget.over")}</Text>
          </View>
          <View style={styles.heroStatDiv} />
          <View style={styles.heroStatItem}>
            <Text style={[styles.heroStatVal, { color: "#6EE7B7" }]}>{safeCount}</Text>
            <Text style={styles.heroStatLbl}>{t("budget.onTrack")}</Text>
          </View>
        </View>
      </LinearGradient>

      {/* No budgets state */}
      {budgetRows.length === 0 && (
        <View style={styles.emptyCard}>
          <Ionicons name="pie-chart-outline" size={36} color={colors.gray500} />
          <Text style={styles.emptyTitle}>{t("budget.noBudgets")}</Text>
          <Text style={styles.emptySub}>{t("budget.noBudgetsSub")}</Text>
          <Pressable
            style={styles.emptyBtn}
            onPress={() => navigation.navigate("ManageCategories")}
          >
            <Ionicons name="add" size={16} color="#FFF" />
            <Text style={styles.emptyBtnText}>{t("budget.setBudget")}</Text>
          </Pressable>
        </View>
      )}

      {/* Budget rows */}
      {budgetRows.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t("budget.breakdown")}</Text>

          {budgetRows.map((row) => {
            const statusIcon = row.overBudget
              ? "close-circle"
              : row.pct > 75
              ? "alert-circle"
              : "checkmark-circle";
            const statusColor = row.overBudget
              ? "#EF4444"
              : row.pct > 75
              ? "#F59E0B"
              : "#22C55E";

            return (
              <View key={row.cat.id} style={styles.card}>
                {/* Header */}
                <View style={styles.cardHeader}>
                  <View style={[styles.catIcon, { backgroundColor: row.cat.color + "22" }]}>
                    <Ionicons name={row.cat.icon} size={20} color={row.cat.color} />
                  </View>
                  <View style={styles.cardInfo}>
                    <Text style={styles.catName}>{categoryLabel(row.cat, t)}</Text>
                    <Text style={styles.catSub}>
                      {t("budget.limit")}: {row.budget.monthly_limit.toFixed(0)} {t("accounts.egp")}
                    </Text>
                  </View>
                  <View style={styles.cardRight}>
                    <Ionicons name={statusIcon} size={18} color={statusColor} />
                    <Text style={[styles.pctText, { color: statusColor }]}>
                      {row.pct.toFixed(0)}%
                    </Text>
                  </View>
                </View>

                {/* Amounts row */}
                <View style={styles.amountsRow}>
                  <View style={styles.amountItem}>
                    <Text style={styles.amountLabel}>{t("budget.spent")}</Text>
                    <Text style={[styles.amountVal, { color: row.overBudget ? "#EF4444" : colors.gray800 }]}>
                      {row.spent.toFixed(0)}
                    </Text>
                  </View>
                  <View style={styles.amountDivider} />
                  <View style={styles.amountItem}>
                    <Text style={styles.amountLabel}>
                      {row.overBudget ? t("budget.over") : t("budget.remaining")}
                    </Text>
                    <Text style={[
                      styles.amountVal,
                      { color: row.overBudget ? "#EF4444" : "#22C55E" }
                    ]}>
                      {row.overBudget
                        ? `+${(row.spent - row.budget.monthly_limit).toFixed(0)}`
                        : row.remaining.toFixed(0)}
                    </Text>
                  </View>
                  <View style={styles.amountDivider} />
                  <View style={styles.amountItem}>
                    <Text style={styles.amountLabel}>{t("budget.budget")}</Text>
                    <Text style={styles.amountVal}>{row.budget.monthly_limit.toFixed(0)}</Text>
                  </View>
                </View>

                {/* Progress bar */}
                <BudgetProgressBar
                  pct={row.pct}
                  color={row.cat.color}
                  overBudget={row.overBudget}
                />

                {row.overBudget && (
                  <View style={styles.overTag}>
                    <Ionicons name="warning" size={11} color="#EF4444" />
                    <Text style={styles.overTagText}>{t("budget.overBy", { amount: (row.spent - row.budget.monthly_limit).toFixed(0) })}</Text>
                  </View>
                )}
              </View>
            );
          })}
        </View>
      )}

      {/* Unbudgeted categories */}
      {unbudgetedCats.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>{t("budget.unbudgeted")}</Text>
            <Pressable onPress={() => setShowAll((v) => !v)} style={styles.toggleBtn}>
              <Text style={styles.toggleBtnText}>
                {showAll ? t("common.hide") : t("common.show")}
              </Text>
            </Pressable>
          </View>

          {showAll && (
            <View style={styles.unbudgetedGrid}>
              {unbudgetedCats.map((cat) => {
                const spent = thisMonthExpenses
                  .filter((tx) => tx.category_id === cat.id)
                  .reduce((sum, tx) => sum + toEgp(tx), 0);
                return (
                  <View key={cat.id} style={styles.unbudgetedCard}>
                    <View style={[styles.unbudgetedIcon, { backgroundColor: cat.color + "22" }]}>
                      <Ionicons name={cat.icon} size={18} color={cat.color} />
                    </View>
                    <Text style={styles.unbudgetedName} numberOfLines={1}>{categoryLabel(cat, t)}</Text>
                    <Text style={[styles.unbudgetedSpent, { color: spent > 0 ? colors.expenseColor : colors.gray500 }]}>
                      {spent > 0 ? spent.toFixed(0) : "—"}
                    </Text>
                    <Pressable
                      style={styles.setBudgetChip}
                      onPress={() => navigation.navigate("ManageCategories")}
                    >
                      <Text style={styles.setBudgetChipText}>{t("budget.set")}</Text>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

      {/* Shortcut to categories */}
      <Pressable
        style={({ pressed }) => [styles.manageBtn, pressed && { opacity: 0.7 }]}
        onPress={() => navigation.navigate("ManageCategories")}
      >
        <Ionicons name="settings-outline" size={18} color={colors.primary400} />
        <Text style={styles.manageBtnText}>{t("budget.manageCategories")}</Text>
        <Ionicons name="chevron-forward" size={16} color={colors.gray500} />
      </Pressable>

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.gray100 },
    content: { padding: 16, paddingBottom: 40, gap: 12 },

    // Hero
    hero: {
      borderRadius: 26, padding: 24, overflow: "hidden",
      elevation: 10, shadowColor: "#059669",
      shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.3,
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
    heroMonth: {
      fontSize: 11, fontWeight: "700", color: "rgba(255,255,255,0.55)",
      textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 6,
    },
    heroLabel: { fontSize: 13, color: "rgba(255,255,255,0.6)", fontWeight: "500", marginBottom: 4 },
    heroAmount: { fontSize: 34, fontWeight: "900", color: "#FFF", letterSpacing: -0.5, marginBottom: 14 },
    heroBarWrap: { marginBottom: 18, gap: 6 },
    heroBarTrack: {
      height: 10, backgroundColor: "rgba(0,0,0,0.2)",
      borderRadius: 5, overflow: "hidden",
    },
    heroBarFill: { height: 10, borderRadius: 5 },
    heroBarLabel: { fontSize: 11, color: "rgba(255,255,255,0.6)", fontWeight: "600" },
    heroStats: {
      flexDirection: "row", backgroundColor: "rgba(0,0,0,0.15)",
      borderRadius: 16, padding: 14,
    },
    heroStatItem: { flex: 1, alignItems: "center" },
    heroStatVal: { fontSize: 18, fontWeight: "900", color: "#FFF" },
    heroStatLbl: {
      fontSize: 10, fontWeight: "600", color: "rgba(255,255,255,0.5)",
      textTransform: "uppercase", letterSpacing: 0.5, marginTop: 2,
    },
    heroStatDiv: { width: 1, backgroundColor: "rgba(255,255,255,0.15)" },

    // Section
    section: { gap: 10 },
    sectionRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    sectionTitle: {
      fontSize: 12, fontWeight: "800", color: colors.gray500,
      textTransform: "uppercase", letterSpacing: 0.8,
    },
    toggleBtn: {
      backgroundColor: colors.primary100, paddingHorizontal: 12,
      paddingVertical: 5, borderRadius: 10,
    },
    toggleBtnText: { fontSize: 12, fontWeight: "700", color: colors.primary400 },

    // Budget card
    card: {
      backgroundColor: colors.surface, borderRadius: 20, padding: 16,
      borderWidth: 1, borderColor: colors.border,
      elevation: 2, shadowColor: "#000", shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.05,
    },
    cardHeader: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 12 },
    catIcon: {
      width: 44, height: 44, borderRadius: 14,
      justifyContent: "center", alignItems: "center",
    },
    cardInfo: { flex: 1 },
    catName: { fontSize: 15, fontWeight: "800", color: colors.gray800, letterSpacing: -0.2 },
    catSub: { fontSize: 11, color: colors.gray500, fontWeight: "500", marginTop: 2 },
    cardRight: { alignItems: "center", gap: 3 },
    pctText: { fontSize: 13, fontWeight: "800" },
    amountsRow: {
      flexDirection: "row", backgroundColor: colors.gray100,
      borderRadius: 12, padding: 12,
    },
    amountItem: { flex: 1, alignItems: "center" },
    amountLabel: { fontSize: 10, fontWeight: "600", color: colors.gray500, textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3 },
    amountVal: { fontSize: 14, fontWeight: "800", color: colors.gray800 },
    amountDivider: { width: 1, backgroundColor: colors.border },
    overTag: {
      flexDirection: "row", alignItems: "center", gap: 4,
      marginTop: 8, backgroundColor: "#EF444418",
      paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, alignSelf: "flex-start",
    },
    overTagText: { fontSize: 11, fontWeight: "700", color: "#EF4444" },

    // Unbudgeted
    unbudgetedGrid: { gap: 8 },
    unbudgetedCard: {
      flexDirection: "row", alignItems: "center", gap: 10,
      backgroundColor: colors.surface, borderRadius: 16, padding: 12,
      borderWidth: 1, borderColor: colors.border,
    },
    unbudgetedIcon: {
      width: 36, height: 36, borderRadius: 10,
      justifyContent: "center", alignItems: "center",
    },
    unbudgetedName: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.gray700 },
    unbudgetedSpent: { fontSize: 13, fontWeight: "800" },
    setBudgetChip: {
      backgroundColor: colors.primary100, paddingHorizontal: 10,
      paddingVertical: 5, borderRadius: 10,
    },
    setBudgetChipText: { fontSize: 11, fontWeight: "700", color: colors.primary400 },

    // Empty
    emptyCard: {
      backgroundColor: colors.surface, borderRadius: 22, padding: 32,
      alignItems: "center", gap: 10,
      borderWidth: 1, borderColor: colors.border,
    },
    emptyTitle: { fontSize: 17, fontWeight: "800", color: colors.gray700, marginTop: 6 },
    emptySub: { fontSize: 13, color: colors.gray500, textAlign: "center", lineHeight: 20 },
    emptyBtn: {
      flexDirection: "row", alignItems: "center", gap: 6,
      backgroundColor: "#059669", paddingHorizontal: 18,
      paddingVertical: 11, borderRadius: 14, marginTop: 6,
    },
    emptyBtnText: { fontSize: 14, fontWeight: "700", color: "#FFF" },

    // Manage btn
    manageBtn: {
      flexDirection: "row", alignItems: "center", gap: 12,
      backgroundColor: colors.surface, borderRadius: 16, padding: 16,
      borderWidth: 1, borderColor: colors.border,
    },
    manageBtnText: { flex: 1, fontSize: 14, fontWeight: "700", color: colors.gray800 },
  });
