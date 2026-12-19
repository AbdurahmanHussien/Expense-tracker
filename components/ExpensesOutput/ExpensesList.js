import { View, Text, StyleSheet, SectionList } from "react-native";
import { useTranslation } from "react-i18next";
import { useCallback, useMemo, useState, useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import ExpenseItem from "./ExpenseItem";
import { useTheme } from "../../store/theme-context";
import { fetchAllTransactionTags, fetchTransactionsWithPhotos, fetchAllTransactionSplits } from "../../utils/database";
import { getLocalDateString, parseLocalDate } from "../../utils/date";

function ExpensesList({ transactions }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = useMemo(() => getStyles(colors), [colors]);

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

  const [today, setToday] = useState(() => getLocalDateString(new Date()));
  const [yesterday, setYesterday] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    return getLocalDateString(d);
  });

  // Refresh "today" / "yesterday" at midnight so labels stay correct
  useEffect(() => {
    const scheduleRefresh = () => {
      const now = new Date();
      const msUntilMidnight =
        new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() - now.getTime();
      return setTimeout(() => {
        const newToday = getLocalDateString(new Date());
        const prev = new Date();
        prev.setDate(prev.getDate() - 1);
        setToday(newToday);
        setYesterday(getLocalDateString(prev));
        scheduleRefresh(); // reschedule for next midnight
      }, msUntilMidnight);
    };
    const timer = scheduleRefresh();
    return () => clearTimeout(timer);
  }, []);

  const sections = useMemo(() => {
    const grouped = {};
    transactions.forEach((tx) => {
      const dateKey = getLocalDateString(tx.date);
      if (!grouped[dateKey]) grouped[dateKey] = [];
      grouped[dateKey].push(tx);
    });
    return Object.keys(grouped)
      .sort((a, b) => b.localeCompare(a))
      .map((dateKey) => ({ title: dateKey, data: grouped[dateKey] }));
  }, [transactions]);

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

  return (
    <SectionList
      sections={sections}
      keyExtractor={keyExtractor}
      renderItem={renderItem}
      renderSectionHeader={renderSectionHeader}
      stickySectionHeadersEnabled={false}
      initialNumToRender={15}
      maxToRenderPerBatch={10}
      windowSize={7}
      removeClippedSubviews={true}
    />
  );
}

export default ExpensesList;

const getStyles = (colors) =>
  StyleSheet.create({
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
  });
