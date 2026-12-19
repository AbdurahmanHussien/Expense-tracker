import { useState, useContext, useMemo } from "react";
import { View, Text, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import Svg, { Path, Circle, Line, Text as SvgText, Defs, LinearGradient as SvgGradient, Stop, Rect } from "react-native-svg";
import { useTheme } from "../../store/theme-context";
import { AppContext } from "../../store/app-context";
import { txAmountInEgp } from "../../utils/money";
import { parseLocalDate } from "../../utils/date";
import { categoryLabel } from "../../utils/categoryLabel";

const CHART_WIDTH = 320;
const CHART_HEIGHT = 180;
const PADDING = { top: 20, right: 16, bottom: 30, left: 48 };
const PLOT_W = CHART_WIDTH - PADDING.left - PADDING.right;
const PLOT_H = CHART_HEIGHT - PADDING.top - PADDING.bottom;

const BAR_CHART_HEIGHT = 200;

function getMonthLabel(date) {
  return date.toLocaleString("default", { month: "short" });
}

function getMonthData(transactions, accounts, exchangeRate, monthsBack = 6) {
  const now = new Date();
  const months = [];
  const accountMap = {};
  accounts.forEach((a) => { accountMap[a.id] = a.currency || "EGP"; });

  for (let i = monthsBack - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    months.push({ date: d, key: monthKey, income: 0, expense: 0 });
  }

  transactions.forEach((tx) => {
    const txDate = tx.date instanceof Date ? tx.date : parseLocalDate(tx.date);
    const txKey = `${txDate.getFullYear()}-${String(txDate.getMonth() + 1).padStart(2, "0")}`;
    const monthEntry = months.find((m) => m.key === txKey);
    if (!monthEntry) return;

    const amount = txAmountInEgp(tx, accounts, exchangeRate);
    if (amount == null) return;

    if (tx.type === "income") monthEntry.income += amount;
    else if (tx.type === "expense") monthEntry.expense += amount;
  });

  return months;
}

function buildPath(points, plotW, plotH, maxVal) {
  if (points.length === 0) return "";
  const stepX = plotW / Math.max(points.length - 1, 1);
  return points
    .map((val, i) => {
      const x = PADDING.left + i * stepX;
      const y = PADDING.top + PLOT_H - (val / maxVal) * PLOT_H;
      return `${i === 0 ? "M" : "L"}${x},${y}`;
    })
    .join(" ");
}

function buildAreaPath(points, plotW, plotH, maxVal) {
  if (points.length === 0) return "";
  const stepX = plotW / Math.max(points.length - 1, 1);
  let path = `M${PADDING.left},${PADDING.top + PLOT_H}`;
  points.forEach((val, i) => {
    const x = PADDING.left + i * stepX;
    const y = PADDING.top + PLOT_H - (val / maxVal) * PLOT_H;
    path += ` L${x},${y}`;
  });
  path += ` L${PADDING.left + (points.length - 1) * stepX},${PADDING.top + PLOT_H} Z`;
  return path;
}

export default function TrendChart() {
  const { transactions, accounts, categories, exchangeRate } = useContext(AppContext);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const s = getStyles(colors);

  const [activeTab, setActiveTab] = useState("trend"); // "trend" | "categories"
  const [tooltip, setTooltip] = useState(null);

  const monthData = useMemo(
    () => getMonthData(transactions, accounts, exchangeRate, 6),
    [transactions, accounts, exchangeRate]
  );

  const accountMap = useMemo(() => {
    const map = {};
    accounts.forEach((a) => { map[a.id] = a.currency || "EGP"; });
    return map;
  }, [accounts]);

  // Category breakdown for current month
  const categoryData = useMemo(() => {
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const catMap = {};

    transactions.forEach((tx) => {
      if (tx.type !== "expense" || !tx.category_id || tx.date < startOfMonth) return;
      const amount = txAmountInEgp(tx, accounts, exchangeRate);
      if (amount == null) return;
      catMap[tx.category_id] = (catMap[tx.category_id] || 0) + amount;
    });

    return Object.entries(catMap)
      .map(([catId, amount]) => {
        const cat = categories.find((c) => c.id === +catId);
        return cat ? { ...cat, amount } : null;
      })
      .filter(Boolean)
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5);
  }, [transactions, categories, accounts, exchangeRate]);

  // ── LINE CHART ───────────────────────────────────────────────────────────
  const incomePoints = monthData.map((m) => m.income);
  const expensePoints = monthData.map((m) => m.expense);
  const allVals = [...incomePoints, ...expensePoints];
  const maxVal = Math.max(...allVals, 1);

  const incomePath = buildPath(incomePoints, PLOT_W, PLOT_H, maxVal);
  const expensePath = buildPath(expensePoints, PLOT_W, PLOT_H, maxVal);
  const incomeAreaPath = buildAreaPath(incomePoints, PLOT_W, PLOT_H, maxVal);
  const expenseAreaPath = buildAreaPath(expensePoints, PLOT_W, PLOT_H, maxVal);
  const stepX = PLOT_W / Math.max(monthData.length - 1, 1);

  // ── BAR CHART ────────────────────────────────────────────────────────────
  const maxCatAmount = Math.max(...categoryData.map((c) => c.amount), 1);

  return (
    <View style={s.card}>
      {/* Tab Selector */}
      <View style={s.tabRow}>
        <Pressable
          onPress={() => setActiveTab("trend")}
          style={[s.tab, activeTab === "trend" && s.tabActive]}
        >
          <Ionicons name="trending-up" size={14} color={activeTab === "trend" ? "#FFF" : colors.gray500} />
          <Text style={[s.tabText, activeTab === "trend" && s.tabTextActive]}>
            {t("charts.trend")}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setActiveTab("categories")}
          style={[s.tab, activeTab === "categories" && s.tabActive]}
        >
          <Ionicons name="bar-chart" size={14} color={activeTab === "categories" ? "#FFF" : colors.gray500} />
          <Text style={[s.tabText, activeTab === "categories" && s.tabTextActive]}>
            {t("charts.categories")}
          </Text>
        </Pressable>
      </View>

      {activeTab === "trend" ? (
        <View>
          {/* Legend */}
          <View style={s.legendRow}>
            <View style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: colors.incomeColor }]} />
              <Text style={s.legendText}>{t("analytics.income")}</Text>
            </View>
            <View style={s.legendItem}>
              <View style={[s.legendDot, { backgroundColor: colors.expenseColor }]} />
              <Text style={s.legendText}>{t("analytics.expenses")}</Text>
            </View>
          </View>

          <Svg width={CHART_WIDTH} height={CHART_HEIGHT} style={{ alignSelf: "center" }}>
            <Defs>
              <SvgGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.incomeColor} stopOpacity="0.25" />
                <Stop offset="1" stopColor={colors.incomeColor} stopOpacity="0" />
              </SvgGradient>
              <SvgGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor={colors.expenseColor} stopOpacity="0.2" />
                <Stop offset="1" stopColor={colors.expenseColor} stopOpacity="0" />
              </SvgGradient>
            </Defs>

            {/* Grid lines */}
            {[0, 0.25, 0.5, 0.75, 1].map((pct) => {
              const y = PADDING.top + PLOT_H * (1 - pct);
              return (
                <Line key={pct} x1={PADDING.left} y1={y} x2={PADDING.left + PLOT_W} y2={y}
                  stroke={colors.border} strokeWidth={1} strokeDasharray="4,4" />
              );
            })}

            {/* Y-axis labels */}
            {[0, 0.5, 1].map((pct) => {
              const y = PADDING.top + PLOT_H * (1 - pct);
              const val = maxVal * pct;
              return (
                <SvgText key={`y-${pct}`} x={PADDING.left - 6} y={y + 4}
                  fontSize={9} fill={colors.gray500} textAnchor="end" fontWeight="600">
                  {val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val.toFixed(0)}
                </SvgText>
              );
            })}

            {/* Area fills */}
            <Path d={incomeAreaPath} fill="url(#incomeGrad)" />
            <Path d={expenseAreaPath} fill="url(#expenseGrad)" />

            {/* Lines */}
            <Path d={incomePath} stroke={colors.incomeColor} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />
            <Path d={expensePath} stroke={colors.expenseColor} strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" />

            {/* Data points */}
            {monthData.map((m, i) => {
              const x = PADDING.left + i * stepX;
              const yIncome = PADDING.top + PLOT_H - (m.income / maxVal) * PLOT_H;
              const yExpense = PADDING.top + PLOT_H - (m.expense / maxVal) * PLOT_H;
              return (
                <View key={m.key}>
                  <Circle cx={x} cy={yIncome} r={4} fill={colors.incomeColor} stroke={colors.surface} strokeWidth={2} />
                  <Circle cx={x} cy={yExpense} r={4} fill={colors.expenseColor} stroke={colors.surface} strokeWidth={2} />
                </View>
              );
            })}

            {/* X-axis labels */}
            {monthData.map((m, i) => {
              const x = PADDING.left + i * stepX;
              return (
                <SvgText key={`x-${m.key}`} x={x} y={CHART_HEIGHT - 6}
                  fontSize={10} fill={colors.gray500} textAnchor="middle" fontWeight="600">
                  {getMonthLabel(m.date)}
                </SvgText>
              );
            })}
          </Svg>
        </View>
      ) : (
        <View style={s.barChartContainer}>
          {categoryData.length === 0 ? (
            <View style={s.emptyBars}>
              <Ionicons name="bar-chart-outline" size={28} color={colors.gray500} />
              <Text style={s.emptyText}>{t("charts.noData")}</Text>
            </View>
          ) : (
            categoryData.map((cat) => {
              const pct = (cat.amount / maxCatAmount) * 100;
              return (
                <View key={cat.id} style={s.barRow}>
                  <View style={s.barLabel}>
                    <Ionicons name={cat.icon} size={16} color={cat.color} />
                    <Text style={s.barName} numberOfLines={1}>{categoryLabel(cat, t)}</Text>
                  </View>
                  <View style={s.barTrack}>
                    <View style={[s.barFill, { width: `${pct}%`, backgroundColor: cat.color }]} />
                  </View>
                  <Text style={s.barAmount}>{cat.amount.toFixed(0)}</Text>
                </View>
              );
            })
          )}
        </View>
      )}
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      elevation: 2,
      shadowColor: "#000",
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
    },
    tabRow: {
      flexDirection: "row",
      backgroundColor: colors.gray100,
      borderRadius: 14,
      padding: 3,
      gap: 3,
      marginBottom: 14,
    },
    tab: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingVertical: 8,
      borderRadius: 11,
    },
    tabActive: {
      backgroundColor: colors.primary500,
      elevation: 2,
      shadowColor: colors.primary500,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
    },
    tabText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray500,
    },
    tabTextActive: {
      color: "#FFF",
    },
    legendRow: {
      flexDirection: "row",
      justifyContent: "center",
      gap: 20,
      marginBottom: 6,
    },
    legendItem: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
    },
    legendDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    legendText: {
      fontSize: 11,
      fontWeight: "600",
      color: colors.gray500,
    },
    barChartContainer: {
      gap: 10,
      paddingTop: 4,
    },
    barRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
    },
    barLabel: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      width: 100,
    },
    barName: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.gray700,
      flex: 1,
    },
    barTrack: {
      flex: 1,
      height: 22,
      backgroundColor: colors.gray100,
      borderRadius: 11,
      overflow: "hidden",
    },
    barFill: {
      height: "100%",
      borderRadius: 11,
      minWidth: 4,
    },
    barAmount: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray800,
      width: 50,
      textAlign: "right",
    },
    emptyBars: {
      alignItems: "center",
      paddingVertical: 24,
      gap: 8,
    },
    emptyText: {
      fontSize: 13,
      color: colors.gray500,
      fontWeight: "500",
    },
  });
