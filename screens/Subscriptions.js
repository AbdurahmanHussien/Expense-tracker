import { useContext, useMemo, useLayoutEffect } from "react";
import { View, Text, StyleSheet, FlatList, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as Haptics from "expo-haptics";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import { CURRENCY_SYMBOLS } from "../utils/currency";
import { amountInEgp } from "../utils/money";
import { parseLocalDate } from "../utils/date";

function formatDue(nextDue) {
  if (!nextDue) return "—";
  const d = parseLocalDate(nextDue);
  if (isNaN(d.getTime())) return nextDue;
  return d.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

export default function Subscriptions({ navigation }) {
  const { recurring, accounts, categories, exchangeRate } = useContext(AppContext);
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const s = getStyles(colors);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t("subscriptions.title"),
      headerRight: () => (
        <Pressable
          onPress={() => {
            Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            navigation.navigate("RecurringTransactions");
          }}
          style={{ marginRight: 16 }}
          hitSlop={12}
        >
          <Ionicons name="add" size={26} color={colors.primary200} />
        </Pressable>
      ),
    });
  }, [navigation, t, colors]);

  const items = useMemo(() => {
    return recurring
      .filter((r) => Number(r.is_subscription) === 1 && r.is_active)
      .sort((a, b) => (a.next_due || "").localeCompare(b.next_due || ""));
  }, [recurring]);

  const estimate = useMemo(() => {
    let m = 0;
    items.forEach((r) => {
      if (r.type !== "expense") return;
      const acc = accounts.find((a) => a.id === r.account_id);
      const cur = acc?.currency || "EGP";
      const amtEgp = amountInEgp(r.amount || 0, cur, exchangeRate);
      if (amtEgp == null) return;
      if (r.frequency === "monthly") m += amtEgp;
      else if (r.frequency === "weekly") m += amtEgp * 4;
      else if (r.frequency === "daily") m += amtEgp * 30;
    });
    return m;
  }, [items, accounts, exchangeRate]);

  function renderItem({ item }) {
    const acc = accounts.find((a) => a.id === item.account_id);
    const cur = acc?.currency || "EGP";
    const sym = CURRENCY_SYMBOLS[cur] || cur;
    const cat = categories.find((c) => c.id === item.category_id);

    return (
      <Pressable
        style={({ pressed }) => [s.row, pressed && s.rowPressed]}
        onPress={() => {
          Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          navigation.navigate("RecurringTransactions");
        }}
      >
        <View style={[s.iconWrap, { backgroundColor: (cat?.color || colors.primary400) + "22" }]}>
          <Ionicons
            name="repeat"
            size={20}
            color={cat?.color || colors.primary400}
          />
        </View>
        <View style={s.rowBody}>
          <Text style={s.rowTitle} numberOfLines={1}>{item.description}</Text>
          <Text style={s.rowMeta}>
            {t("subscriptions.next")}: {formatDue(item.next_due)}
            {acc ? ` · ${acc.name}` : ""}
          </Text>
        </View>
        <Text style={s.rowAmt}>
          {item.amount?.toFixed?.(2) ?? item.amount} {sym}
        </Text>
      </Pressable>
    );
  }

  return (
    <View style={s.root}>
      <View style={s.hero}>
        <Text style={s.heroLabel}>{t("subscriptions.monthlyEstimate")}</Text>
        <Text style={s.heroVal}>
          ~{estimate.toFixed(2)} {CURRENCY_SYMBOLS.EGP}
        </Text>
        <Text style={s.heroHint}>{t("subscriptions.estimateHint")}</Text>
      </View>

      {items.length === 0 ? (
        <View style={s.empty}>
          <Ionicons name="albums-outline" size={48} color={colors.gray400} />
          <Text style={s.emptyTitle}>{t("subscriptions.empty")}</Text>
          <Text style={s.emptySub}>{t("subscriptions.emptyHint")}</Text>
          <Pressable
            style={s.cta}
            onPress={() => navigation.navigate("RecurringTransactions")}
          >
            <Text style={s.ctaText}>{t("subscriptions.openRecurring")}</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(it) => String(it.id)}
          renderItem={renderItem}
          contentContainerStyle={s.list}
        />
      )}
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.gray100 },
    hero: {
      margin: 16,
      padding: 18,
      backgroundColor: colors.surface,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.border,
    },
    heroLabel: { fontSize: 13, color: colors.gray500, marginBottom: 4 },
    heroVal: { fontSize: 24, fontWeight: "800", color: colors.expenseColor },
    heroHint: { fontSize: 12, color: colors.gray500, marginTop: 8 },
    list: { paddingHorizontal: 16, paddingBottom: 100 },
    row: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 14,
      marginBottom: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    rowPressed: { opacity: 0.92 },
    iconWrap: {
      width: 44,
      height: 44,
      borderRadius: 12,
      alignItems: "center",
      justifyContent: "center",
      marginRight: 12,
    },
    rowBody: { flex: 1, minWidth: 0 },
    rowTitle: { fontSize: 16, fontWeight: "700", color: colors.gray800 },
    rowMeta: { fontSize: 12, color: colors.gray500, marginTop: 4 },
    rowAmt: { fontSize: 15, fontWeight: "700", color: colors.gray800 },
    empty: {
      flex: 1,
      alignItems: "center",
      justifyContent: "center",
      padding: 32,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: "700",
      color: colors.gray800,
      marginTop: 16,
      textAlign: "center",
    },
    emptySub: {
      fontSize: 14,
      color: colors.gray500,
      marginTop: 8,
      textAlign: "center",
    },
    cta: {
      marginTop: 20,
      backgroundColor: colors.primary400,
      paddingHorizontal: 20,
      paddingVertical: 12,
      borderRadius: 12,
    },
    ctaText: { color: "#fff", fontWeight: "700" },
  });
