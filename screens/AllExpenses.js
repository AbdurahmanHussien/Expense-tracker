import { useContext, useState, useMemo, useEffect } from "react";
import {
  View,
  Text,
  TextInput,
  Pressable,
  ScrollView,
  StyleSheet,
  Modal,
  Platform,
} from "react-native";
import DateTimePicker from "@react-native-community/datetimepicker";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as FileSystem from "expo-file-system/legacy";
import * as Sharing from "expo-sharing";
import * as Haptics from "expo-haptics";
import { AppContext } from "../store/app-context";
import { useTheme } from "../store/theme-context";
import ExpensesOutput from "../components/ExpensesOutput/ExpensesOutput";
import IconButton from "../components/UI/IconButton";
import { getLocalDateString } from "../utils/date";
import { categoryLabel } from "../utils/categoryLabel";

function AllExpenses() {
  const { transactions, accounts, categories, tags } = useContext(AppContext);
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = useMemo(() => getStyles(colors), [colors]);

  const [searchQuery, setSearchQuery] = useState("");
  const [filterType, setFilterType] = useState(null);
  const [filterCategoryId, setFilterCategoryId] = useState(null);
  const [filterTagId, setFilterTagId] = useState(null);
  const [filterAccountId, setFilterAccountId] = useState(null);
  const [dateFrom, setDateFrom] = useState(null);
  const [dateTo, setDateTo] = useState(null);
  const [showDatePanel, setShowDatePanel] = useState(false);
  // which picker is open: null | 'from' | 'to'
  const [activePicker, setActivePicker] = useState(null);
  const [searchFocused, setSearchFocused] = useState(false);
  const [tagMap, setTagMap] = useState({});
  const [photoTxIds, setPhotoTxIds] = useState(new Set());

  useEffect(() => {
    (async () => {
      try {
        const { fetchAllTransactionTags, fetchTransactionsWithPhotos } = require("../utils/database");
        const allTags = await fetchAllTransactionTags();
        const tMap = {};
        allTags.forEach((tt) => {
          if (!tMap[tt.transaction_id]) tMap[tt.transaction_id] = [];
          tMap[tt.transaction_id].push(tt.tag_id);
        });
        setTagMap(tMap);
        const photoRows = await fetchTransactionsWithPhotos();
        setPhotoTxIds(new Set(photoRows.map((r) => r.transaction_id)));
      } catch { }
    })();
  }, [transactions]);

  const catNameById = useMemo(() => {
    const m = {};
    categories.forEach((c) => { m[c.id] = (categoryLabel(c, t) || "").toLowerCase(); });
    return m;
  }, [categories, t]);

  const accNameById = useMemo(() => {
    const m = {};
    accounts.forEach((a) => { m[a.id] = (a.name || "").toLowerCase(); });
    return m;
  }, [accounts]);

  const tagNameById = useMemo(() => {
    const m = {};
    (tags || []).forEach((tg) => { m[tg.id] = (tg.name || "").toLowerCase(); });
    return m;
  }, [tags]);

  const filtered = useMemo(() => {
    let result = transactions;

    if (searchQuery.trim()) {
      const qLower = searchQuery.trim().toLowerCase();

      if (qLower === "has:photo" || qLower === ":photo" || qLower === "#photo") {
        result = result.filter((tx) => photoTxIds.has(tx.id));
      } else {
        result = result.filter((tx) => {
          if ((tx.description || "").toLowerCase().includes(qLower)) return true;
          if ((tx.notes || "").toLowerCase().includes(qLower)) return true;
          if (catNameById[tx.category_id]?.includes(qLower)) return true;
          if (accNameById[tx.account_id]?.includes(qLower)) return true;
          const tids = tagMap[tx.id];
          if (tids) {
            for (let i = 0; i < tids.length; i++) {
              if (tagNameById[tids[i]]?.includes(qLower)) return true;
            }
          }
          return false;
        });
      }
    }

    if (filterType) {
      result = result.filter((tx) => tx.type === filterType);
    }

    if (filterCategoryId) {
      result = result.filter((tx) => tx.category_id === filterCategoryId);
    }

    if (filterTagId) {
      result = result.filter((tx) => tagMap[tx.id]?.includes(filterTagId));
    }

    if (filterAccountId) {
      result = result.filter((tx) => tx.account_id === filterAccountId || tx.transfer_to_account_id === filterAccountId);
    }

    if (dateFrom) {
      const from = new Date(dateFrom); from.setHours(0, 0, 0, 0);
      result = result.filter((tx) => tx.date >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo); to.setHours(23, 59, 59, 999);
      result = result.filter((tx) => tx.date <= to);
    }

    return result;
  }, [transactions, searchQuery, filterType, filterCategoryId, filterTagId, filterAccountId, dateFrom, dateTo, tagMap, photoTxIds, catNameById, accNameById, tagNameById]);

  const fmtDate = (d) => d ? new Date(d).toLocaleDateString() : null;

  const typeFilters = [
    { key: null, label: t("search.all"), icon: "layers-outline" },
    { key: "expense", label: t("form.expense"), icon: "arrow-up-circle-outline" },
    { key: "income", label: t("form.income"), icon: "arrow-down-circle-outline" },
    { key: "transfer", label: t("form.transfer"), icon: "swap-horizontal-outline" },
  ];

  const hasFilters = searchQuery || filterType || filterCategoryId || filterTagId || filterAccountId || dateFrom || dateTo;

  function clearAllFilters() {
    setSearchQuery("");
    setFilterType(null);
    setFilterCategoryId(null);
    setFilterTagId(null);
    setFilterAccountId(null);
    setDateFrom(null);
    setDateTo(null);
  }

  async function exportToCSV() {
    try {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

      const header = "Date,Type,Category,Account,Amount,Description\n";
      const rows = filtered.map(tx => {
        const cat = categories.find(c => c.id === tx.category_id);
        const catName = cat ? categoryLabel(cat, t) : "";
        const acc = accounts.find(a => a.id === tx.account_id);
        const accName = acc ? acc.name : "";

        // Wrap every text field in quotes and escape internal double-quotes
        const csvField = (val) => `"${String(val).replace(/"/g, '""')}"`;

        return `${getLocalDateString(tx.date)},${csvField(tx.type)},${csvField(catName)},${csvField(accName)},${tx.amount},${csvField(tx.description || "")}`;
      }).join("\n");

      const csvData = header + rows;

      const uri = FileSystem.documentDirectory + "transactions_export.csv";
      await FileSystem.writeAsStringAsync(uri, csvData, { encoding: "utf8" });

      const isAvailable = await Sharing.isAvailableAsync();
      if (isAvailable) {
        await Sharing.shareAsync(uri, {
          mimeType: "text/csv",
          dialogTitle: t("all.export"),
          UTI: "public.comma-separated-values-text"
        });
      }
    } catch (err) {
      alert(t("all.exportError"));
    }
  }

  return (
    <View style={styles.container}>
      {/* Search and Export Bar */}
      <View style={styles.topRow}>
        <View style={[styles.searchBar, searchFocused && styles.searchBarFocused]}>
          <Ionicons
            name="search"
            size={18}
            color={searchFocused ? colors.primary400 : colors.gray500}
          />
          <TextInput
            style={styles.searchInput}
            placeholder={t("search.placeholder")}
            placeholderTextColor={colors.gray500}
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setSearchFocused(true)}
            onBlur={() => setSearchFocused(false)}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery("")} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color={colors.gray500} />
            </Pressable>
          )}
        </View>
        <Pressable
          style={({ pressed }) => [styles.exportBtn, pressed && styles.pressed]}
          onPress={exportToCSV}
        >
          <Ionicons name="download-outline" size={22} color={colors.primary500} />
        </Pressable>
      </View>
      <Text style={styles.searchHint}>{t("search.hasPhotoHint")}</Text>

      {/* Date range toggle button */}
      <Pressable
        style={[styles.dateRangeBtn, (dateFrom || dateTo) && styles.dateRangeBtnActive]}
        onPress={() => setShowDatePanel((v) => !v)}
      >
        <Ionicons
          name="calendar"
          size={15}
          color={(dateFrom || dateTo) ? "#FFF" : colors.primary400}
        />
        <Text style={[(dateFrom || dateTo) ? styles.dateRangeBtnTextActive : styles.dateRangeBtnText]}>
          {dateFrom || dateTo
            ? `${fmtDate(dateFrom) ?? "…"} → ${fmtDate(dateTo) ?? "…"}`
            : t("search.dateRange")}
        </Text>
        {(dateFrom || dateTo) && (
          <Pressable
            hitSlop={10}
            onPress={(e) => { e.stopPropagation(); setDateFrom(null); setDateTo(null); }}
          >
            <Ionicons name="close-circle" size={16} color="rgba(255,255,255,0.8)" />
          </Pressable>
        )}
      </Pressable>

      {/* Date Range Panel */}
      {showDatePanel && (
        <View style={styles.datePanel}>
          {/* FROM */}
          <Pressable
            style={styles.datePanelBtn}
            onPress={() => setActivePicker(activePicker === "from" ? null : "from")}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.primary400} />
            <View style={{ flex: 1 }}>
              <Text style={styles.datePanelLabel}>{t("search.dateFrom")}</Text>
              <Text style={styles.datePanelVal}>
                {fmtDate(dateFrom) ?? t("search.datePlaceholder")}
              </Text>
            </View>
            {dateFrom && (
              <Pressable onPress={() => setDateFrom(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.gray500} />
              </Pressable>
            )}
          </Pressable>

          {activePicker === "from" && Platform.OS === "android" && (
            <DateTimePicker
              value={dateFrom ? new Date(dateFrom) : new Date()}
              mode="date"
              display="calendar"
              maximumDate={dateTo ? new Date(dateTo) : new Date()}
              onChange={(e, d) => {
                setActivePicker(null);
                if (e.type === "set" && d) setDateFrom(d);
              }}
            />
          )}

          <View style={styles.datePanelDivider} />

          {/* TO */}
          <Pressable
            style={styles.datePanelBtn}
            onPress={() => setActivePicker(activePicker === "to" ? null : "to")}
          >
            <Ionicons name="calendar-outline" size={16} color={colors.primary400} />
            <View style={{ flex: 1 }}>
              <Text style={styles.datePanelLabel}>{t("search.dateTo")}</Text>
              <Text style={styles.datePanelVal}>
                {fmtDate(dateTo) ?? t("search.datePlaceholder")}
              </Text>
            </View>
            {dateTo && (
              <Pressable onPress={() => setDateTo(null)} hitSlop={8}>
                <Ionicons name="close-circle" size={16} color={colors.gray500} />
              </Pressable>
            )}
          </Pressable>

          {activePicker === "to" && Platform.OS === "android" && (
            <DateTimePicker
              value={dateTo ? new Date(dateTo) : new Date()}
              mode="date"
              display="calendar"
              minimumDate={dateFrom ? new Date(dateFrom) : undefined}
              maximumDate={new Date()}
              onChange={(e, d) => {
                setActivePicker(null);
                if (e.type === "set" && d) setDateTo(d);
              }}
            />
          )}

          {/* Quick presets */}
          <View style={styles.presets}>
            {[
              { label: t("search.presetThisMonth"), action: () => { const n = new Date(); setDateFrom(new Date(n.getFullYear(), n.getMonth(), 1)); setDateTo(new Date()); setShowDatePanel(false); } },
              { label: t("search.presetLastMonth"), action: () => { const n = new Date(); setDateFrom(new Date(n.getFullYear(), n.getMonth() - 1, 1)); setDateTo(new Date(n.getFullYear(), n.getMonth(), 0)); setShowDatePanel(false); } },
              { label: t("search.preset30d"), action: () => { const n = new Date(); const f = new Date(); f.setDate(f.getDate() - 30); setDateFrom(f); setDateTo(n); setShowDatePanel(false); } },
              { label: t("search.preset90d"), action: () => { const n = new Date(); const f = new Date(); f.setDate(f.getDate() - 90); setDateFrom(f); setDateTo(n); setShowDatePanel(false); } },
            ].map((p) => (
              <Pressable key={p.label} style={styles.presetChip} onPress={p.action}>
                <Text style={styles.presetText}>{p.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      )}

      {/* Type Filter Chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        style={styles.filterRow}
        contentContainerStyle={styles.filterRowContent}
      >
        {typeFilters.map((f) => {
          const active = filterType === f.key;
          return (
            <Pressable
              key={f.key ?? "all"}
              style={[styles.chip, active && styles.chipActive]}
              onPress={() => setFilterType(f.key)}
            >
              <Ionicons
                name={f.icon}
                size={15}
                color={active ? "#FFF" : colors.gray500}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {f.label}
              </Text>
            </Pressable>
          );
        })}

        {/* Category filter chips */}
        {categories.map((cat) => {
          const active = filterCategoryId === cat.id;
          return (
            <Pressable
              key={`cat-${cat.id}`}
              style={[
                styles.chip,
                active && { backgroundColor: cat.color, borderColor: cat.color },
              ]}
              onPress={() => setFilterCategoryId(active ? null : cat.id)}
            >
              <Ionicons
                name={cat.icon}
                size={15}
                color={active ? "#FFF" : cat.color}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {categoryLabel(cat, t)}
              </Text>
            </Pressable>
          );
        })}

        {/* Account filter chips */}
        {accounts.map((acc) => {
          const active = filterAccountId === acc.id;
          const isUsd = (acc.currency || "EGP") === "USD";
          const accentColor = isUsd ? colors.error500 : colors.primary400;
          return (
            <Pressable
              key={`acc-${acc.id}`}
              style={[
                styles.chip,
                active && { backgroundColor: accentColor, borderColor: accentColor },
              ]}
              onPress={() => setFilterAccountId(active ? null : acc.id)}
            >
              <Ionicons
                name={isUsd ? "card-outline" : "wallet-outline"}
                size={15}
                color={active ? "#FFF" : accentColor}
              />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {acc.name}
              </Text>
            </Pressable>
          );
        })}

        {/* Tag filter chips */}
        {tags && tags.map((tag) => {
          const active = filterTagId === tag.id;
          return (
            <Pressable
              key={`tag-${tag.id}`}
              style={[
                styles.chip,
                active && { backgroundColor: tag.color, borderColor: tag.color },
              ]}
              onPress={() => setFilterTagId(active ? null : tag.id)}
            >
              <View style={[{ width: 8, height: 8, borderRadius: 4, backgroundColor: active ? "#FFF" : tag.color }]} />
              <Text style={[styles.chipText, active && styles.chipTextActive]}>
                {tag.name}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Results count */}
      {hasFilters && (
        <View style={styles.resultBar}>
          <View style={styles.resultPill}>
            <Text style={styles.resultText}>
              {t("search.results", { count: filtered.length })}
            </Text>
          </View>
          <Pressable
            onPress={clearAllFilters}
            hitSlop={8}
          >
            <Text style={styles.clearText}>{t("search.clearAll")}</Text>
          </Pressable>
        </View>
      )}

      <ExpensesOutput
        transactions={filtered}
        periodName={t("all.total")}
        fallbackText={t("summary.noTransactions")}
      />
    </View>
  );
}

export default AllExpenses;

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    topRow: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingTop: 12,
      paddingBottom: 4,
      gap: 12,
    },
    searchHint: {
      fontSize: 11,
      color: colors.gray500,
      paddingHorizontal: 18,
      paddingBottom: 8,
      lineHeight: 15,
    },
    searchBar: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 11,
      gap: 10,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    searchBarFocused: {
      borderColor: colors.primary400,
      backgroundColor: colors.surface,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      color: colors.gray800,
      padding: 0,
    },
    filterRow: {
      maxHeight: 52,
    },
    filterRowContent: {
      paddingHorizontal: 16,
      paddingVertical: 8,
      gap: 8,
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 14,
      paddingVertical: 8,
      borderRadius: 24,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipActive: {
      backgroundColor: colors.primary500,
      borderColor: colors.primary500,
      elevation: 2,
      shadowColor: colors.primary500,
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
    },
    chipText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray500,
    },
    chipTextActive: {
      color: "#FFF",
    },
    resultBar: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingHorizontal: 20,
      paddingVertical: 6,
    },
    resultPill: {
      backgroundColor: colors.primary50,
      paddingHorizontal: 10,
      paddingVertical: 3,
      borderRadius: 10,
    },
    resultText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.primary400,
    },
    clearText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.primary400,
    },
    exportBtn: {
      width: 44,
      height: 44,
      backgroundColor: colors.surface,
      borderRadius: 14,
      justifyContent: "center",
      alignItems: "center",
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    pressed: {
      opacity: 0.7,
      backgroundColor: colors.gray200,
    },
    // Date range button
    dateRangeBtn: {
      flexDirection: "row", alignItems: "center", gap: 8,
      marginHorizontal: 16, marginBottom: 8,
      paddingHorizontal: 14, paddingVertical: 10,
      borderRadius: 16, backgroundColor: colors.surface,
      borderWidth: 1.5, borderColor: colors.primary400 + "60",
    },
    dateRangeBtnActive: {
      backgroundColor: colors.primary500,
      borderColor: colors.primary500,
      elevation: 3,
      shadowColor: colors.primary500,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.3,
    },
    dateRangeBtnText: { flex: 1, fontSize: 13, fontWeight: "700", color: colors.primary400 },
    dateRangeBtnTextActive: { flex: 1, fontSize: 13, fontWeight: "700", color: "#FFF" },
    // Date panel
    datePanel: {
      marginHorizontal: 16, marginBottom: 8,
      backgroundColor: colors.surface,
      borderRadius: 18, padding: 14,
      borderWidth: 1, borderColor: colors.border,
      elevation: 3,
      shadowColor: "#000", shadowRadius: 8,
      shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.06,
      gap: 4,
    },
    datePanelBtn: {
      flexDirection: "row", alignItems: "center", gap: 10,
      paddingVertical: 10, paddingHorizontal: 4,
    },
    datePanelLabel: { fontSize: 10, fontWeight: "700", color: colors.gray500, textTransform: "uppercase", letterSpacing: 0.5 },
    datePanelVal: { fontSize: 14, fontWeight: "700", color: colors.gray800, marginTop: 1 },
    datePanelDivider: { height: 1, backgroundColor: colors.border, marginVertical: 4 },
    // Quick presets
    presets: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.border, marginTop: 4 },
    presetChip: {
      paddingHorizontal: 12, paddingVertical: 6, borderRadius: 12,
      backgroundColor: colors.primary100,
    },
    presetText: { fontSize: 12, fontWeight: "700", color: colors.primary400 },
  });
