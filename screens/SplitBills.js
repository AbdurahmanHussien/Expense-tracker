import { useContext, useEffect, useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  ActivityIndicator,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import {
  fetchAllTransactionSplits,
  updateSplitSettled,
} from "../utils/database";
import { parseLocalDate } from "../utils/date";

export default function SplitBills({ navigation }) {
  const { transactions, categories, accounts } = useContext(AppContext);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const [splits, setSplits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("unsettled"); // "unsettled" | "all"

  const gradientColors = isDark
    ? [colors.primary800, colors.primary500, colors.primary400]
    : [colors.primary700, colors.primary500, colors.primary400];

  const loadSplits = useCallback(async () => {
    try {
      setLoading(true);
      const rows = await fetchAllTransactionSplits();
      setSplits(rows);
    } catch (e) {
      console.warn("Failed to load splits", e);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSplits();
  }, [loadSplits]);

  // Map transaction id → transaction object
  const txMap = useMemo(() => {
    const m = {};
    transactions.forEach((tx) => { m[tx.id] = tx; });
    return m;
  }, [transactions]);

  const categoryMap = useMemo(() => {
    const m = {};
    categories.forEach((c) => { m[c.id] = c; });
    return m;
  }, [categories]);

  const accountMap = useMemo(() => {
    const m = {};
    accounts.forEach((a) => { m[a.id] = a; });
    return m;
  }, [accounts]);

  // Group splits by transaction
  const grouped = useMemo(() => {
    // Only include splits whose parent transaction exists
    const validSplits = splits.filter((s) => txMap[s.transaction_id]);
    const byTx = {};
    validSplits.forEach((s) => {
      if (!byTx[s.transaction_id]) byTx[s.transaction_id] = [];
      byTx[s.transaction_id].push(s);
    });

    return Object.entries(byTx)
      .map(([txId, txSplits]) => ({
        tx: txMap[+txId],
        splits: txSplits,
      }))
      .filter(({ splits: txSplits }) => {
        if (filter === "unsettled") return txSplits.some((s) => !s.is_settled);
        return true;
      })
      .sort((a, b) => b.tx.date - a.tx.date);
  }, [splits, txMap, filter]);

  // Totals
  const totalOwed = useMemo(
    () => splits.filter((s) => !s.is_settled).reduce((sum, s) => sum + s.amount, 0),
    [splits]
  );
  const totalSettled = useMemo(
    () => splits.filter((s) => s.is_settled).reduce((sum, s) => sum + s.amount, 0),
    [splits]
  );
  const peopleCount = useMemo(
    () => new Set(splits.filter((s) => !s.is_settled).map((s) => s.person_name)).size,
    [splits]
  );

  async function handleToggleSettle(split) {
    const newValue = !split.is_settled;
    try {
      await updateSplitSettled(split.id, newValue);
      setSplits((prev) =>
        prev.map((s) => s.id === split.id ? { ...s, is_settled: newValue ? 1 : 0 } : s)
      );
    } catch (e) {
      Alert.alert(t("common.error"), e.message);
    }
  }

  function handleSettleAll(txSplits) {
    Alert.alert(
      t("splits.settleAllTitle"),
      t("splits.settleAllMsg"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("splits.settleAll"),
          onPress: async () => {
            try {
              const unsettled = txSplits.filter((s) => !s.is_settled);
              await Promise.all(unsettled.map((s) => updateSplitSettled(s.id, true)));
              setSplits((prev) =>
                prev.map((s) =>
                  unsettled.find((u) => u.id === s.id)
                    ? { ...s, is_settled: 1 }
                    : s
                )
              );
            } catch (e) {
              Alert.alert(t("common.error"), e.message);
            }
          },
        },
      ]
    );
  }

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: "center", alignItems: "center" }]}>
        <ActivityIndicator size="large" color={colors.primary400} />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Hero */}
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.hero, { shadowColor: colors.primary500 }]}
      >
        <View style={styles.heroDecor1} />
        <View style={styles.heroDecor2} />

        <View style={styles.heroIconWrap}>
          <Ionicons name="people" size={22} color="rgba(255,255,255,0.9)" />
        </View>
        <Text style={styles.heroLabel}>{t("splits.screenTitle")}</Text>
        <Text style={styles.heroAmount}>
          {totalOwed.toFixed(2)} {t("splits.currencyLabel")}
        </Text>
        <Text style={styles.heroSub}>{t("splits.owedBy", { count: peopleCount })}</Text>

        <View style={styles.heroStats}>
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>{t("splits.unsettled")}</Text>
            <Text style={styles.heroStatValue}>
              {splits.filter((s) => !s.is_settled).length}
            </Text>
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>{t("splits.settled")}</Text>
            <Text style={styles.heroStatValue}>
              {splits.filter((s) => s.is_settled).length}
            </Text>
          </View>
          <View style={styles.heroStatDivider} />
          <View style={styles.heroStatItem}>
            <Text style={styles.heroStatLabel}>{t("splits.totalCollected")}</Text>
            <Text style={styles.heroStatValue}>{totalSettled.toFixed(0)}</Text>
          </View>
        </View>
      </LinearGradient>

      {/* Filter tabs */}
      <View style={styles.filterRow}>
        {["unsettled", "all"].map((f) => (
          <Pressable
            key={f}
            style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterBtnText, filter === f && styles.filterBtnTextActive]}>
              {t(`splits.filter_${f}`)}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Empty state */}
      {grouped.length === 0 && (
        <View style={styles.emptyState}>
          <View style={styles.emptyIconWrap}>
            <Ionicons name="checkmark-done-circle-outline" size={44} color={colors.incomeColor} />
          </View>
          <Text style={styles.emptyTitle}>
            {filter === "unsettled" ? t("splits.allSettled") : t("splits.noSplits")}
          </Text>
          <Text style={styles.emptySub}>
            {filter === "unsettled" ? t("splits.allSettledSub") : t("splits.noSplitsSub")}
          </Text>
        </View>
      )}

      {/* Split groups */}
      {grouped.map(({ tx, splits: txSplits }) => {
        const cat = categoryMap[tx.category_id];
        const acc = accountMap[tx.account_id];
        const unsettledCount = txSplits.filter((s) => !s.is_settled).length;
        const allSettled = unsettledCount === 0;

        return (
          <View key={tx.id} style={[styles.card, allSettled && styles.cardSettled]}>
            {/* Transaction header */}
            <View style={styles.cardHeader}>
              <View style={[styles.catIcon, { backgroundColor: (cat?.color || colors.primary500) + "22" }]}>
                <Ionicons
                  name={cat?.icon || "receipt-outline"}
                  size={20}
                  color={cat?.color || colors.primary500}
                />
              </View>
              <View style={styles.cardHeaderInfo}>
                <Text style={styles.cardTitle} numberOfLines={1}>{tx.description}</Text>
                <View style={styles.cardMeta}>
                  <Text style={styles.cardMetaText}>
                    {tx.date instanceof Date
                      ? tx.date.toLocaleDateString()
                      : parseLocalDate(tx.date).toLocaleDateString()}
                  </Text>
                  {acc && (
                    <>
                      <Text style={styles.cardMetaDot}>·</Text>
                      <Text style={styles.cardMetaText}>{acc.name}</Text>
                    </>
                  )}
                </View>
              </View>
              <View style={styles.cardHeaderRight}>
                <Text style={styles.cardAmount}>{tx.amount.toFixed(2)}</Text>
                {!allSettled && (
                  <Pressable
                    style={[styles.settleAllBtn, { backgroundColor: colors.primary100, borderColor: colors.primary200 }]}
                    onPress={() => handleSettleAll(txSplits)}
                  >
                    <Text style={[styles.settleAllText, { color: colors.primary500 }]}>{t("splits.settleAll")}</Text>
                  </Pressable>
                )}
                {allSettled && (
                  <View style={styles.settledBadge}>
                    <Ionicons name="checkmark-circle" size={13} color={colors.incomeColor} />
                    <Text style={styles.settledBadgeText}>{t("debts.settled")}</Text>
                  </View>
                )}
              </View>
            </View>

            {/* Split rows */}
            <View style={styles.splitsSection}>
              {txSplits.map((split) => {
                const settled = !!split.is_settled;
                return (
                  <Pressable
                    key={split.id}
                    style={[styles.splitRow, settled && styles.splitRowSettled]}
                    onPress={() => handleToggleSettle(split)}
                  >
                    <View style={[
                      styles.splitCheck,
                      settled && { backgroundColor: colors.incomeColor, borderColor: colors.incomeColor }
                    ]}>
                      {settled && <Ionicons name="checkmark" size={13} color="#FFF" />}
                    </View>
                    <Text style={[styles.splitName, settled && styles.splitNameSettled]}>
                      {split.person_name}
                    </Text>
                    <Text style={[
                      styles.splitAmount,
                      { color: settled ? colors.incomeColor : colors.expenseColor }
                    ]}>
                      {split.amount.toFixed(2)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {/* Progress bar */}
            {txSplits.length > 0 && (
              <View style={styles.progressBar}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${(txSplits.filter((s) => s.is_settled).length / txSplits.length) * 100}%`,
                      backgroundColor: colors.incomeColor,
                    },
                  ]}
                />
              </View>
            )}
            <Text style={styles.progressLabel}>
              {txSplits.filter((s) => s.is_settled).length}/{txSplits.length} {t("splits.settled")}
            </Text>
          </View>
        );
      })}

      <View style={{ height: 40 }} />
    </ScrollView>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    content: {
      padding: 16,
      paddingBottom: 40,
      gap: 12,
    },

    // Hero
    hero: {
      borderRadius: 26,
      padding: 24,
      overflow: "hidden",
      elevation: 10,
      shadowRadius: 24,
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.3,
    },
    heroDecor1: {
      position: "absolute", top: -40, right: -40,
      width: 140, height: 140, borderRadius: 70,
      backgroundColor: "rgba(255,255,255,0.06)",
    },
    heroDecor2: {
      position: "absolute", bottom: -30, left: -30,
      width: 100, height: 100, borderRadius: 50,
      backgroundColor: "rgba(255,255,255,0.04)",
    },
    heroIconWrap: {
      width: 44, height: 44, borderRadius: 14,
      backgroundColor: "rgba(255,255,255,0.15)",
      justifyContent: "center", alignItems: "center", marginBottom: 12,
    },
    heroLabel: {
      fontSize: 11, fontWeight: "700",
      color: "rgba(255,255,255,0.6)",
      textTransform: "uppercase", letterSpacing: 1.2, marginBottom: 4,
    },
    heroAmount: {
      fontSize: 34, fontWeight: "900", color: "#FFF",
      letterSpacing: -0.5, marginBottom: 4,
    },
    heroSub: {
      fontSize: 12, fontWeight: "500",
      color: "rgba(255,255,255,0.6)", marginBottom: 18,
    },
    heroStats: {
      flexDirection: "row",
      backgroundColor: "rgba(0,0,0,0.15)",
      borderRadius: 16, padding: 14, gap: 12,
    },
    heroStatItem: { flex: 1, alignItems: "center" },
    heroStatLabel: {
      fontSize: 10, fontWeight: "600",
      color: "rgba(255,255,255,0.5)",
      textTransform: "uppercase", letterSpacing: 0.5, marginBottom: 3,
    },
    heroStatValue: { fontSize: 15, fontWeight: "800", color: "#FFF" },
    heroStatDivider: { width: 1, backgroundColor: "rgba(255,255,255,0.15)" },

    // Filter
    filterRow: {
      flexDirection: "row",
      backgroundColor: colors.surface,
      borderRadius: 16, padding: 4, gap: 4,
      borderWidth: 1, borderColor: colors.border,
    },
    filterBtn: {
      flex: 1, paddingVertical: 10,
      alignItems: "center", borderRadius: 12,
    },
    filterBtnActive: {
      backgroundColor: colors.primary500,
      elevation: 3, shadowColor: colors.primary500,
      shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3,
    },
    filterBtnText: { fontSize: 13, fontWeight: "700", color: colors.gray500 },
    filterBtnTextActive: { color: "#FFF" },

    // Card
    card: {
      backgroundColor: colors.surface,
      borderRadius: 22, padding: 16,
      borderWidth: 1, borderColor: colors.border,
      elevation: 3,
      shadowColor: "#000", shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.06,
    },
    cardSettled: { opacity: 0.75 },

    cardHeader: {
      flexDirection: "row", alignItems: "flex-start",
      gap: 12, marginBottom: 14,
    },
    catIcon: {
      width: 44, height: 44, borderRadius: 14,
      justifyContent: "center", alignItems: "center",
    },
    cardHeaderInfo: { flex: 1 },
    cardTitle: {
      fontSize: 15, fontWeight: "800", color: colors.gray800,
      letterSpacing: -0.2,
    },
    cardMeta: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: 3 },
    cardMetaText: { fontSize: 11, fontWeight: "500", color: colors.gray500 },
    cardMetaDot: { fontSize: 11, color: colors.gray500 },
    cardHeaderRight: { alignItems: "flex-end", gap: 4 },
    cardAmount: {
      fontSize: 17, fontWeight: "900",
      color: colors.expenseColor, letterSpacing: -0.3,
    },
    settleAllBtn: {
      paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: 8, borderWidth: 1,
    },
    settleAllText: { fontSize: 11, fontWeight: "700" },
    settledBadge: {
      flexDirection: "row", alignItems: "center", gap: 3,
      backgroundColor: colors.incomeColor + "18",
      paddingHorizontal: 8, paddingVertical: 3,
      borderRadius: 8,
    },
    settledBadgeText: { fontSize: 11, fontWeight: "700", color: colors.incomeColor },

    // Split rows
    splitsSection: {
      backgroundColor: colors.gray100,
      borderRadius: 14, overflow: "hidden",
      marginBottom: 10,
    },
    splitRow: {
      flexDirection: "row", alignItems: "center",
      paddingHorizontal: 14, paddingVertical: 12,
      gap: 12, borderBottomWidth: 1, borderBottomColor: colors.border,
    },
    splitRowSettled: { opacity: 0.65 },
    splitCheck: {
      width: 22, height: 22, borderRadius: 11,
      borderWidth: 2, borderColor: colors.border,
      justifyContent: "center", alignItems: "center",
    },
    splitName: { flex: 1, fontSize: 14, fontWeight: "600", color: colors.gray800 },
    splitNameSettled: {
      textDecorationLine: "line-through", color: colors.gray500,
    },
    splitAmount: { fontSize: 14, fontWeight: "800" },

    // Progress
    progressBar: {
      height: 4, backgroundColor: colors.border,
      borderRadius: 2, overflow: "hidden", marginBottom: 4,
    },
    progressFill: { height: 4, borderRadius: 2 },
    progressLabel: {
      fontSize: 11, fontWeight: "600", color: colors.gray500, textAlign: "right",
    },

    // Empty
    emptyState: { alignItems: "center", paddingVertical: 50, gap: 12 },
    emptyIconWrap: {
      width: 80, height: 80, borderRadius: 28,
      backgroundColor: colors.surface,
      justifyContent: "center", alignItems: "center",
      borderWidth: 1, borderColor: colors.border,
    },
    emptyTitle: { fontSize: 17, fontWeight: "800", color: colors.gray700 },
    emptySub: {
      fontSize: 13, color: colors.gray500, textAlign: "center",
      lineHeight: 20, maxWidth: 240,
    },
  });
