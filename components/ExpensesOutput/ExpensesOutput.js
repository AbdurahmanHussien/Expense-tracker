import { View, Text, SectionList, StyleSheet } from "react-native";
import { useCallback, useMemo, useState, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";
import ExpensesSummary from "./ExpensesSummary";
import ExpenseItem from "./ExpenseItem";
import { fetchAllTransactionTags, fetchTransactionsWithPhotos, fetchAllTransactionSplits } from "../../utils/database";
import { parseLocalDate } from "../../utils/date";

function ExpensesOutput({ transactions, periodName, fallbackText }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const sorted = useMemo(
    () => [...transactions].sort((a, b) => b.date - a.date),
    [transactions]
  );

  const [tagMap, setTagMap] = useState({});
  const [photoSet, setPhotoSet] = useState(new Set());
  const [splitMap, setSplitMap] = useState({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [allTags, photoTxs, allSplits] = await Promise.all([
          fetchAllTransactionTags(),
          fetchTransactionsWithPhotos(),
          fetchAllTransactionSplits(),
        ]);
        if (cancelled) return;
        const tMap = {};
        allTags.forEach((tt) => {
          if (!tMap[tt.transaction_id]) tMap[tt.transaction_id] = [];
          tMap[tt.transaction_id].push(tt.tag_id);
        });
        setTagMap(tMap);
        setPhotoSet(new Set(photoTxs.map((p) => p.transaction_id)));
        const sMap = {};
        allSplits.forEach((s) => {
          sMap[s.transaction_id] = (sMap[s.transaction_id] || 0) + 1;
        });
        setSplitMap(sMap);
      } catch { }
    })();
    return () => { cancelled = true; };
  }, [transactions]);

  // Returns "YYYY-MM-DD" in LOCAL time (avoids UTC off-by-one near midnight)
  const getLocalDateStr = (d) => {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };

  const [today, setToday] = useState(() => getLocalDateStr(new Date()));
  const [yesterday, setYesterday] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateStr(d);
  });

  // Refresh "today" / "yesterday" at midnight so labels stay correct
  useEffect(() => {
    const scheduleRefresh = () => {
      const now = new Date();
      const msUntilMidnight =
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() - now.getTime();
      return setTimeout(() => {
        const newToday = getLocalDateStr(new Date());
        const prev = new Date();
        prev.setDate(prev.getDate() - 1);
        setToday(newToday);
        setYesterday(getLocalDateStr(prev));
        scheduleRefresh(); // reschedule for next midnight
      }, msUntilMidnight);
    };
    const timer = scheduleRefresh();
    return () => clearTimeout(timer);
  }, []);

  const sections = useMemo(() => {
    const grouped = {};
    sorted.forEach((tx) => {
      const dateKey = getLocalDateStr(tx.date);
      if (!grouped[dateKey]) grouped[dateKey] = [];
      grouped[dateKey].push(tx);
    });
    return Object.keys(grouped)
      .sort((a, b) => b.localeCompare(a))
      .map((dateKey) => ({ title: dateKey, data: grouped[dateKey] }));
  }, [sorted]);

  const formatDateHeader = useCallback(
    (dateStr) => {
      if (dateStr === today) return t("list.today");
      if (dateStr === yesterday) return t("list.yesterday");
      const d = parseLocalDate(dateStr);
      return d.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
    },
    [today, yesterday, t]
  );

  const renderSectionHeader = useCallback(
    ({ section: { title } }) => (
      <View style={styles.dateHeader}>
        <View style={styles.dateIconWrap}>
          <Ionicons name="calendar-outline" size={12} color={colors.gray500} />
        </View>
        <Text style={styles.dateText}>{formatDateHeader(title)}</Text>
        <View style={styles.dateLine} />
      </View>
    ),
    [styles, colors, formatDateHeader]
  );

  const renderItem = useCallback(
    ({ item }) => (
      <ExpenseItem
        id={item.id}
        description={item.description}
        amount={item.amount}
        date={item.date}
        type={item.type}
        account_id={item.account_id}
        transfer_to_account_id={item.transfer_to_account_id}
        category_id={item.category_id}
        tagIds={tagMap[item.id]}
        hasPhotos={photoSet.has(item.id)}
        splitCount={splitMap[item.id] || 0}
      />
    ),
    [tagMap, photoSet, splitMap]
  );

  const keyExtractor = useCallback((item) => item.id.toString(), []);

  const ListHeader = useMemo(
    () => <ExpensesSummary transactions={sorted} periodName={periodName} />,
    [sorted, periodName]
  );

  const ListEmpty = useMemo(
    () => (
      <View style={styles.emptyContainer}>
        <View style={styles.emptyIconWrapper}>
          <Ionicons name="receipt-outline" size={48} color={colors.gray500} />
        </View>
        <Text style={styles.emptyTitle}>{t("summary.noTransactions")}</Text>
        <Text style={styles.emptyHint}>{t("summary.noTransactionsHint")}</Text>
      </View>
    ),
    [styles, colors, t]
  );

  return (
    <SectionList
      style={styles.container}
      contentContainerStyle={styles.contentContainer}
      sections={sections}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      ListHeaderComponent={ListHeader}
      ListEmptyComponent={ListEmpty}
      ListFooterComponent={<View style={{ height: 90 }} />}
      stickySectionHeadersEnabled={false}
      initialNumToRender={15}
      maxToRenderPerBatch={10}
      windowSize={7}
      removeClippedSubviews={true}
      keyboardShouldPersistTaps="handled"
    />
  );
}

export default ExpensesOutput;

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    contentContainer: {
      padding: 16,
    },
    dateHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 18,
      marginBottom: 6,
      paddingHorizontal: 4,
    },
    dateIconWrap: {
      width: 22,
      height: 22,
      borderRadius: 7,
      backgroundColor: colors.primary50,
      alignItems: "center",
      justifyContent: "center",
    },
    dateLine: {
      flex: 1,
      height: 1,
      backgroundColor: colors.border,
    },
    dateText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray500,
      letterSpacing: 0.3,
    },
    emptyContainer: {
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 60,
      paddingHorizontal: 24,
    },
    emptyIconWrapper: {
      width: 88,
      height: 88,
      borderRadius: 44,
      backgroundColor: colors.primary50,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 20,
    },
    emptyTitle: {
      fontSize: 17,
      fontWeight: "700",
      color: colors.gray700,
      marginBottom: 6,
      textAlign: "center",
    },
    emptyHint: {
      fontSize: 13,
      color: colors.gray500,
      textAlign: "center",
      lineHeight: 20,
    },
  });
