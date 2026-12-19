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
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import { CURRENCY_SYMBOLS } from "../utils/currency";
import { amountFromEgp, resolveDisplayCurrency, txAmountInEgp } from "../utils/money";
import { categoryLabel } from "../utils/categoryLabel";

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

const MONTHS_AR = [
  "يناير", "فبراير", "مارس", "أبريل", "مايو", "يونيو",
  "يوليو", "أغسطس", "سبتمبر", "أكتوبر", "نوفمبر", "ديسمبر",
];

export default function TopExpenses() {
  const { transactions, accounts, categories, exchangeRate, walletLinkedTxIds } = useContext(AppContext);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t, i18n } = useTranslation();
  const styles = useMemo(() => getStyles(colors), [colors]);
  const isAr = i18n.language === "ar";

  const now = new Date();
  const [selectedYear, setSelectedYear] = useState(now.getFullYear());

  const displayCurrency = resolveDisplayCurrency(accounts, exchangeRate);
  const currencySymbol = CURRENCY_SYMBOLS[displayCurrency] || displayCurrency;
  const shown = (egp) => amountFromEgp(egp, displayCurrency, exchangeRate) ?? 0;

  const accountCurrencyMap = useMemo(() => {
    const m = {};
    accounts.forEach((a) => { m[a.id] = a.currency || "EGP"; });
    return m;
  }, [accounts]);

  const categoryMap = useMemo(() => {
    const m = {};
    categories.forEach((c) => { m[c.id] = c; });
    return m;
  }, [categories]);

  // Build per-month data: top expense + top 3 list
  const monthlyTopData = useMemo(() => {
    // Filter to expense transactions for selected year
    const expenseTxs = transactions.filter(
      (tx) =>
        tx.type === "expense" &&
        !walletLinkedTxIds.has(tx.id) &&
        tx.date instanceof Date &&
        tx.date.getFullYear() === selectedYear
    );

    // Group by month
    const byMonth = {};
    expenseTxs.forEach((tx) => {
      const mIdx = tx.date.getMonth();
      const amt = txAmountInEgp(tx, accounts, exchangeRate);
      if (amt == null) return;
      if (!byMonth[mIdx]) byMonth[mIdx] = [];
      byMonth[mIdx].push({ ...tx, amountEgp: amt });
    });

    // For each month with data, sort descending by amount and take top 3
    const result = [];
    Object.keys(byMonth)
      .map(Number)
      .sort((a, b) => b - a) // newest month first
      .forEach((mIdx) => {
        const sorted = [...byMonth[mIdx]].sort((a, b) => b.amountEgp - a.amountEgp);
        const top = sorted[0];
        result.push({
          monthIdx: mIdx,
          monthLabel: isAr ? MONTHS_AR[mIdx] : MONTHS[mIdx],
          topExpense: top,
          topThree: sorted.slice(0, 3),
          totalExpenses: sorted.reduce((s, tx) => s + tx.amountEgp, 0),
        });
      });

    return result;
  }, [transactions, selectedYear, exchangeRate, accounts, walletLinkedTxIds, isAr]);

  const years = useMemo(() => {
    const ySet = new Set([now.getFullYear()]);
    transactions.forEach((tx) => {
      if (tx.date instanceof Date) ySet.add(tx.date.getFullYear());
    });
    return [...ySet].sort((a, b) => b - a);
  }, [transactions]);

  const overallTop = useMemo(() => {
    if (!monthlyTopData.length) return null;
    return monthlyTopData.reduce(
      (best, m) =>
        m.topExpense.amountEgp > (best?.topExpense?.amountEgp ?? 0) ? m : best,
      null
    );
  }, [monthlyTopData]);

  const grandTotal = useMemo(
    () => monthlyTopData.reduce((s, m) => s + m.totalExpenses, 0),
    [monthlyTopData]
  );

  const gradientColors = isDark
    ? ["#7C3AED", "#A855F7", "#C084FC"]
    : ["#6D28D9", "#7C3AED", "#A855F7"];

  return (
    <ScrollView
      style={styles.scrollView}
      contentContainerStyle={styles.container}
      showsVerticalScrollIndicator={false}
    >
      {/* ── Hero Card ── */}
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.heroCard}
      >
        <View style={styles.heroDecor1} />
        <View style={styles.heroDecor2} />
        <View style={styles.heroDecor3} />

        <View style={styles.heroIconWrap}>
          <Ionicons name="trophy" size={22} color="rgba(255,255,255,0.9)" />
        </View>
        <Text style={styles.heroLabel}>{t("topExpenses.heroLabel")}</Text>
        <Text style={styles.heroYear}>{selectedYear}</Text>

        {overallTop ? (
          <>
            <Text style={styles.heroAmount}>
              {shown(overallTop.topExpense.amountEgp).toFixed(2)} {currencySymbol}
            </Text>
            <Text style={styles.heroSub} numberOfLines={1}>
              {overallTop.topExpense.description || t("topExpenses.noDescription")}
              {"  ·  "}
              {overallTop.monthLabel}
            </Text>
          </>
        ) : (
          <Text style={styles.heroAmount}>—</Text>
        )}

        <View style={styles.heroStats}>
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>{t("topExpenses.totalSpent")}</Text>
            <Text style={styles.heroStatValue}>
              {shown(grandTotal).toFixed(0)} {currencySymbol}
            </Text>
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>{t("topExpenses.monthsActive")}</Text>
            <Text style={styles.heroStatValue}>{monthlyTopData.length}</Text>
          </View>
        </View>
      </LinearGradient>

      {/* ── Year selector ── */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.yearRow}
      >
        {years.map((y) => (
          <Pressable
            key={y}
            style={[styles.yearChip, y === selectedYear && styles.yearChipActive]}
            onPress={() => setSelectedYear(y)}
          >
            <Text style={[styles.yearChipText, y === selectedYear && styles.yearChipTextActive]}>
              {y}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* ── Section header ── */}
      {monthlyTopData.length > 0 && (
        <View style={styles.sectionHeader}>
          <Ionicons name="flame" size={16} color="#F59E0B" />
          <Text style={styles.sectionTitle}>{t("topExpenses.topPerMonth")}</Text>
        </View>
      )}

      {/* ── Month cards ── */}
      {monthlyTopData.length === 0 ? (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="receipt-outline" size={40} color={colors.gray400} />
          </View>
          <Text style={styles.emptyTitle}>{t("topExpenses.noData")}</Text>
          <Text style={styles.emptySub}>{t("topExpenses.noDataHint")}</Text>
        </View>
      ) : (
        monthlyTopData.map((monthData, index) => (
          <MonthCard
            key={monthData.monthIdx}
            monthData={monthData}
            colors={colors}
            styles={styles}
            categoryMap={categoryMap}
            currencySymbol={currencySymbol}
            shown={shown}
            t={t}
            rank={index + 1}
            isTopMonth={index === 0 && monthData.monthIdx === overallTop?.monthIdx}
          />
        ))
      )}

      <View style={{ height: 100 }} />
    </ScrollView>
  );
}

function MonthCard({ monthData, colors, styles, categoryMap, currencySymbol, shown, t, rank, isTopMonth }) {
  const [expanded, setExpanded] = useState(false);
  const { topExpense, topThree, monthLabel, totalExpenses, monthIdx } = monthData;
  const topCat = categoryMap[topExpense.category_id];

  const rankColors = ["#F59E0B", "#94A3B8", "#CD7C2F"]; // gold, silver, bronze
  const rankIcons = ["trophy", "medal", "ribbon"];
  const rankColor = rankColors[rank - 1] || colors.primary400;

  return (
    <Pressable
      style={({ pressed }) => [styles.monthCard, pressed && styles.monthCardPressed]}
      onPress={() => setExpanded((e) => !e)}
    >
      {/* Crown badge for the absolute top month */}
      {isTopMonth && (
        <View style={styles.crownBadge}>
          <Ionicons name="crown" size={12} color="#FFF" />
          <Text style={styles.crownText}>{t("topExpenses.highestMonth")}</Text>
        </View>
      )}

      {/* Month header row */}
      <View style={styles.cardHeader}>
        <View style={[styles.rankBadge, { backgroundColor: rankColor + "22" }]}>
          <Ionicons name={rankIcons[rank - 1] || "ellipse"} size={14} color={rankColor} />
          <Text style={[styles.rankText, { color: rankColor }]}>{rank}</Text>
        </View>

        <View style={styles.cardHeaderMiddle}>
          <Text style={styles.monthLabel}>{monthLabel}</Text>
          <Text style={styles.monthTotalLabel}>
            {t("topExpenses.totalMonth")}: {shown(totalExpenses).toFixed(0)} {currencySymbol}
          </Text>
        </View>

        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={18}
          color={colors.gray400}
        />
      </View>

      {/* Top expense highlight */}
      <View style={styles.topExpenseRow}>
        <View style={[styles.catIconWrap, { backgroundColor: (topCat?.color || colors.primary500) + "22" }]}>
          <Ionicons
            name={topCat?.icon || "receipt-outline"}
            size={20}
            color={topCat?.color || colors.primary500}
          />
        </View>
        <View style={styles.topExpenseInfo}>
          <Text style={styles.topExpenseDesc} numberOfLines={1}>
            {topExpense.description || t("topExpenses.noDescription")}
          </Text>
          {topCat && (
            <View style={styles.catBadge}>
              <View style={[styles.catDot, { backgroundColor: topCat.color }]} />
              <Text style={styles.catName}>{categoryLabel(topCat, t)}</Text>
            </View>
          )}
        </View>
        <View style={styles.topExpenseAmtCol}>
          <Text style={styles.topExpenseAmt}>
            {shown(topExpense.amountEgp).toFixed(2)}
          </Text>
          <Text style={styles.topExpenseCurrency}>{currencySymbol}</Text>
        </View>
      </View>

      {/* Expanded: show top 3 list */}
      {expanded && topThree.length > 1 && (
        <View style={styles.expandedSection}>
          <View style={styles.expandedDivider} />
          <Text style={styles.expandedTitle}>{t("topExpenses.top3Label")}</Text>
          {topThree.map((tx, i) => {
            const cat = categoryMap[tx.category_id];
            const podiumColors = ["#F59E0B", "#94A3B8", "#CD7C2F"];
            return (
              <View key={tx.id} style={styles.expandedRow}>
                <View style={[styles.podiumBadge, { backgroundColor: (podiumColors[i] || colors.gray400) + "18" }]}>
                  <Text style={[styles.podiumNum, { color: podiumColors[i] || colors.gray400 }]}>
                    {i + 1}
                  </Text>
                </View>
                <View style={[styles.smallCatIcon, { backgroundColor: (cat?.color || colors.primary400) + "18" }]}>
                  <Ionicons name={cat?.icon || "receipt-outline"} size={13} color={cat?.color || colors.primary400} />
                </View>
                <Text style={styles.expandedDesc} numberOfLines={1}>
                  {tx.description || t("topExpenses.noDescription")}
                </Text>
                <Text style={styles.expandedAmt}>
                  {shown(tx.amountEgp).toFixed(2)} {currencySymbol}
                </Text>
              </View>
            );
          })}
        </View>
      )}
    </Pressable>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    scrollView: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    container: {
      padding: 16,
      paddingBottom: 40,
      gap: 12,
    },

    // ── Hero ──
    heroCard: {
      borderRadius: 26,
      padding: 24,
      overflow: "hidden",
      elevation: 10,
      shadowColor: "#7C3AED",
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.35,
    },
    heroDecor1: {
      position: "absolute",
      top: -40,
      right: -40,
      width: 140,
      height: 140,
      borderRadius: 70,
      backgroundColor: "rgba(255,255,255,0.06)",
    },
    heroDecor2: {
      position: "absolute",
      bottom: -30,
      left: -30,
      width: 100,
      height: 100,
      borderRadius: 50,
      backgroundColor: "rgba(255,255,255,0.04)",
    },
    heroDecor3: {
      position: "absolute",
      top: 60,
      left: 60,
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: "rgba(255,255,255,0.03)",
    },
    heroIconWrap: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: "rgba(255,255,255,0.15)",
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 12,
    },
    heroLabel: {
      fontSize: 11,
      fontWeight: "700",
      color: "rgba(255,255,255,0.6)",
      textTransform: "uppercase",
      letterSpacing: 1.2,
      marginBottom: 2,
    },
    heroYear: {
      fontSize: 13,
      fontWeight: "600",
      color: "rgba(255,255,255,0.45)",
      marginBottom: 8,
    },
    heroAmount: {
      fontSize: 34,
      fontWeight: "900",
      color: "#FFF",
      letterSpacing: -0.5,
      marginBottom: 4,
    },
    heroSub: {
      fontSize: 12,
      fontWeight: "500",
      color: "rgba(255,255,255,0.6)",
      marginBottom: 18,
    },
    heroStats: {
      flexDirection: "row",
      backgroundColor: "rgba(0,0,0,0.15)",
      borderRadius: 16,
      padding: 14,
      gap: 12,
    },
    heroStatItem: {
      flex: 1,
      alignItems: "center",
    },
    heroStatLabel: {
      fontSize: 10,
      fontWeight: "600",
      color: "rgba(255,255,255,0.5)",
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 3,
    },
    heroStatValue: {
      fontSize: 15,
      fontWeight: "800",
      color: "#FFF",
    },
    heroStatDivider: {
      width: 1,
      backgroundColor: "rgba(255,255,255,0.15)",
    },

    // ── Year chips ──
    yearRow: {
      paddingHorizontal: 4,
      gap: 8,
    },
    yearChip: {
      paddingHorizontal: 18,
      paddingVertical: 9,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      elevation: 1,
    },
    yearChipActive: {
      backgroundColor: "#7C3AED",
      borderColor: "#7C3AED",
      elevation: 4,
      shadowColor: "#7C3AED",
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.3,
    },
    yearChipText: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.gray500,
    },
    yearChipTextActive: {
      color: "#FFF",
    },

    // ── Section header ──
    sectionHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 4,
      marginTop: 4,
    },
    sectionTitle: {
      fontSize: 15,
      fontWeight: "800",
      color: colors.gray800,
      letterSpacing: -0.2,
    },

    // ── Month card ──
    monthCard: {
      backgroundColor: colors.surface,
      borderRadius: 22,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      elevation: 3,
      shadowColor: "#000",
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: 0.06,
      overflow: "hidden",
    },
    monthCardPressed: {
      opacity: 0.88,
      transform: [{ scale: 0.985 }],
    },

    // Crown badge
    crownBadge: {
      position: "absolute",
      top: 0,
      right: 0,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      backgroundColor: "#F59E0B",
      paddingHorizontal: 10,
      paddingVertical: 5,
      borderBottomLeftRadius: 14,
    },
    crownText: {
      fontSize: 10,
      fontWeight: "800",
      color: "#FFF",
    },

    cardHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 14,
    },
    rankBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
      paddingHorizontal: 8,
      paddingVertical: 5,
      borderRadius: 10,
    },
    rankText: {
      fontSize: 12,
      fontWeight: "800",
    },
    cardHeaderMiddle: {
      flex: 1,
    },
    monthLabel: {
      fontSize: 17,
      fontWeight: "800",
      color: colors.gray800,
      letterSpacing: -0.3,
    },
    monthTotalLabel: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.gray500,
      marginTop: 1,
    },

    // Top expense row
    topExpenseRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
      backgroundColor: colors.gray100,
      borderRadius: 16,
      padding: 12,
    },
    catIconWrap: {
      width: 44,
      height: 44,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
    },
    topExpenseInfo: {
      flex: 1,
      gap: 4,
    },
    topExpenseDesc: {
      fontSize: 14,
      fontWeight: "700",
      color: colors.gray800,
    },
    catBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    catDot: {
      width: 7,
      height: 7,
      borderRadius: 3.5,
    },
    catName: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.gray500,
    },
    topExpenseAmtCol: {
      alignItems: "flex-end",
    },
    topExpenseAmt: {
      fontSize: 17,
      fontWeight: "900",
      color: colors.expenseColor,
      letterSpacing: -0.3,
    },
    topExpenseCurrency: {
      fontSize: 10,
      fontWeight: "600",
      color: colors.gray500,
      marginTop: 1,
    },

    // Expanded section
    expandedSection: {
      marginTop: 12,
    },
    expandedDivider: {
      height: 1,
      backgroundColor: colors.border,
      marginBottom: 10,
    },
    expandedTitle: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.gray500,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 8,
    },
    expandedRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginBottom: 8,
    },
    podiumBadge: {
      width: 22,
      height: 22,
      borderRadius: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    podiumNum: {
      fontSize: 11,
      fontWeight: "800",
    },
    smallCatIcon: {
      width: 26,
      height: 26,
      borderRadius: 8,
      justifyContent: "center",
      alignItems: "center",
    },
    expandedDesc: {
      flex: 1,
      fontSize: 13,
      fontWeight: "600",
      color: colors.gray700,
    },
    expandedAmt: {
      fontSize: 13,
      fontWeight: "800",
      color: colors.expenseColor,
    },

    // Empty state
    emptyState: {
      alignItems: "center",
      paddingVertical: 60,
      gap: 12,
    },
    emptyIconWrap: {
      width: 80,
      height: 80,
      borderRadius: 28,
      backgroundColor: colors.surface,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: "800",
      color: colors.gray700,
    },
    emptySub: {
      fontSize: 13,
      color: colors.gray500,
      textAlign: "center",
      lineHeight: 20,
      maxWidth: 240,
    },
  });
