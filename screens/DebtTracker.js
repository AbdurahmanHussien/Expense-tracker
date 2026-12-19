import { useState, useContext, useLayoutEffect } from "react";
import {
  View, Text, StyleSheet, ScrollView, Pressable, TextInput, Alert, Modal,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import {
  insertDebt as insertDebtDB,
  updateDebt as updateDebtDB,
  deleteDebt as deleteDebtDB,
} from "../utils/database";

const ICONS = [
  "person", "people", "home", "car", "card", "cash",
  "school", "medkit", "airplane", "gift", "construct", "phone-portrait",
];
const COLORS = [
  "#F59E0B", "#EF4444", "#3B82F6", "#10B981", "#8B5CF6",
  "#EC4899", "#14B8A6", "#F97316", "#06B6D4", "#6366F1",
];

export default function DebtTracker({ navigation }) {
  const { debts } = useContext(AppContext);
  const appCtx = useContext(AppContext);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const s = getStyles(colors);

  const [filterType, setFilterType] = useState(null); // null = all, "lent", "borrowed"
  const [showModal, setShowModal] = useState(false);
  const [editingDebt, setEditingDebt] = useState(null);

  // Form state
  const [formName, setFormName] = useState("");
  const [formType, setFormType] = useState("lent");
  const [formAmount, setFormAmount] = useState("");
  const [formDueDate, setFormDueDate] = useState("");
  const [formNotes, setFormNotes] = useState("");
  const [formIcon, setFormIcon] = useState(ICONS[0]);
  const [formColor, setFormColor] = useState(COLORS[0]);

  useLayoutEffect(() => {
    navigation.setOptions({
      title: t("debts.title"),
      headerRight: () => (
        <Pressable onPress={openAdd} style={{ marginRight: 16 }} hitSlop={12}>
          <Ionicons name="add" size={26} color={colors.primary200} />
        </Pressable>
      ),
    });
  }, [navigation, t, colors]);

  const gradientColors = isDark
    ? ["#D97706", "#F59E0B", "#FBBF24"]
    : ["#F59E0B", "#FBBF24", "#FDE68A"];

  const filtered = filterType
    ? debts.filter((d) => d.type === filterType)
    : debts;

  const activeDebts = debts.filter((d) => !d.is_settled);
  const totalLent = activeDebts
    .filter((d) => d.type === "lent")
    .reduce((s, d) => s + d.remaining_amount, 0);
  const totalBorrowed = activeDebts
    .filter((d) => d.type === "borrowed")
    .reduce((s, d) => s + d.remaining_amount, 0);

  function openAdd() {
    setEditingDebt(null);
    setFormName(""); setFormType("lent"); setFormAmount("");
    setFormDueDate(""); setFormNotes(""); setFormIcon(ICONS[0]); setFormColor(COLORS[0]);
    setShowModal(true);
  }

  function openEdit(debt) {
    setEditingDebt(debt);
    setFormName(debt.person_name);
    setFormType(debt.type);
    setFormAmount(debt.total_amount.toString());
    setFormDueDate(debt.due_date || "");
    setFormNotes(debt.notes || "");
    setFormIcon(debt.icon || ICONS[0]);
    setFormColor(debt.color || COLORS[0]);
    setShowModal(true);
  }

  async function handleSave() {
    if (!formName.trim() || !formAmount || isNaN(+formAmount) || +formAmount <= 0) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    const data = {
      person_name: formName.trim(),
      type: formType,
      total_amount: +formAmount,
      remaining_amount: editingDebt ? editingDebt.remaining_amount : +formAmount,
      due_date: formDueDate || null,
      notes: formNotes || null,
      icon: formIcon,
      color: formColor,
      is_settled: editingDebt ? editingDebt.is_settled : false,
    };

    if (editingDebt) {
      // If total changed, adjust remaining proportionally
      if (data.total_amount !== editingDebt.total_amount) {
        const paid = editingDebt.total_amount - editingDebt.remaining_amount;
        data.remaining_amount = Math.max(0, data.total_amount - paid);
      }
      await updateDebtDB(editingDebt.id, data);
      appCtx.updateDebtLocal(editingDebt.id, data);
    } else {
      const id = await insertDebtDB(data);
      appCtx.addDebt({ id, ...data, created_at: new Date().toISOString() });
    }
    setShowModal(false);
  }

  function handlePayment(debt) {
    Alert.prompt
      ? Alert.prompt(
        t("debts.recordPayment"),
        t("debts.paymentMsg", { name: debt.person_name }),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.save"),
            onPress: async (val) => {
              const amount = parseFloat(val);
              if (isNaN(amount) || amount <= 0) return;
              const newRemaining = Math.max(0, debt.remaining_amount - amount);
              const isSettled = newRemaining <= 0;
              const data = { ...debt, remaining_amount: newRemaining, is_settled: isSettled };
              await updateDebtDB(debt.id, data);
              appCtx.updateDebtLocal(debt.id, { remaining_amount: newRemaining, is_settled: isSettled });
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            },
          },
        ],
        "plain-text",
        "",
        "decimal-pad"
      )
      : handlePaymentAndroid(debt);
  }

  async function handlePaymentAndroid(debt) {
    // Android doesn't have Alert.prompt, so mark half payment for simplicity
    const halfPayment = debt.remaining_amount / 2;
    Alert.alert(t("debts.recordPayment"), t("debts.paymentHalf", { amount: halfPayment.toFixed(2) }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.save"),
        onPress: async () => {
          const newRemaining = Math.max(0, debt.remaining_amount - halfPayment);
          const isSettled = newRemaining <= 0;
          await updateDebtDB(debt.id, { ...debt, remaining_amount: newRemaining, is_settled: isSettled });
          appCtx.updateDebtLocal(debt.id, { remaining_amount: newRemaining, is_settled: isSettled });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        },
      },
      {
        text: t("debts.settleAll"),
        onPress: async () => {
          await updateDebtDB(debt.id, { ...debt, remaining_amount: 0, is_settled: true });
          appCtx.updateDebtLocal(debt.id, { remaining_amount: 0, is_settled: true });
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        },
      },
    ]);
  }

  function handleDelete(debt) {
    Alert.alert(t("debts.delete"), t("debts.deleteMsg", { name: debt.person_name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"), style: "destructive",
        onPress: async () => {
          await deleteDebtDB(debt.id);
          appCtx.deleteDebtLocal(debt.id);
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
        }
      },
    ]);
  }

  return (
    <View style={s.root}>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        {/* Hero Card */}
        <LinearGradient colors={gradientColors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={s.hero}>
          <View style={s.heroDecor1} />
          <View style={s.heroDecor2} />
          <Text style={s.heroLabel}>{t("debts.netPosition")}</Text>
          <Text style={s.heroAmount}>
            {totalLent >= totalBorrowed ? "+" : "-"}
            {Math.abs(totalLent - totalBorrowed).toFixed(2)}
          </Text>
          <View style={s.heroStats}>
            <View style={s.heroStat}>
              <Ionicons name="arrow-up" size={14} color="rgba(255,255,255,0.7)" />
              <Text style={s.heroStatLabel}>{t("debts.lentLabel")}</Text>
              <Text style={s.heroStatValue}>{totalLent.toFixed(0)}</Text>
            </View>
            <View style={[s.heroDivider]} />
            <View style={s.heroStat}>
              <Ionicons name="arrow-down" size={14} color="rgba(255,255,255,0.7)" />
              <Text style={s.heroStatLabel}>{t("debts.borrowedLabel")}</Text>
              <Text style={s.heroStatValue}>{totalBorrowed.toFixed(0)}</Text>
            </View>
          </View>
        </LinearGradient>

        {/* Filter */}
        <View style={s.filterRow}>
          {[null, "lent", "borrowed"].map((type) => {
            const active = filterType === type;
            return (
              <Pressable
                key={type ?? "all"}
                onPress={() => setFilterType(type)}
                style={[s.filterBtn, active && s.filterBtnActive]}
              >
                <Text style={[s.filterText, active && s.filterTextActive]}>
                  {type === null ? t("search.all") : t(`debts.${type}Label`)}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Debt List */}
        {filtered.length === 0 ? (
          <View style={s.empty}>
            <Ionicons name="people-outline" size={40} color={colors.gray500} />
            <Text style={s.emptyTitle}>{t("debts.noItems")}</Text>
            <Text style={s.emptyHint}>{t("debts.noItemsHint")}</Text>
          </View>
        ) : (
          filtered.map((debt) => {
            const paidPct = ((debt.total_amount - debt.remaining_amount) / debt.total_amount) * 100;
            const isLent = debt.type === "lent";
            const statusColor = debt.is_settled
              ? colors.incomeColor
              : isLent ? colors.accent500 : colors.expenseColor;

            return (
              <Pressable
                key={debt.id}
                style={({ pressed }) => [s.debtCard, pressed && { opacity: 0.8 }]}
                onPress={() => openEdit(debt)}
                onLongPress={() => handleDelete(debt)}
              >
                <View style={s.debtTop}>
                  <View style={[s.debtIcon, { backgroundColor: (debt.color || statusColor) + "18" }]}>
                    <Ionicons name={debt.icon || "person"} size={22} color={debt.color || statusColor} />
                  </View>
                  <View style={s.debtInfo}>
                    <Text style={s.debtName}>{debt.person_name}</Text>
                    <View style={s.debtMeta}>
                      <View style={[s.typeBadge, { backgroundColor: statusColor + "18" }]}>
                        <Text style={[s.typeText, { color: statusColor }]}>
                          {debt.is_settled ? t("debts.settled") : t(`debts.${debt.type}Label`)}
                        </Text>
                      </View>
                      {debt.due_date && (
                        <Text style={s.dueText}>
                          <Ionicons name="calendar-outline" size={10} color={colors.gray500} /> {debt.due_date}
                        </Text>
                      )}
                    </View>
                  </View>
                  <View style={s.debtAmounts}>
                    <Text style={[s.debtRemaining, { color: statusColor }]}>
                      {debt.remaining_amount.toFixed(0)}
                    </Text>
                    <Text style={s.debtTotal}>/ {debt.total_amount.toFixed(0)}</Text>
                  </View>
                </View>

                {/* Progress bar */}
                <View style={s.progressTrack}>
                  <View style={[s.progressFill, {
                    width: `${Math.min(paidPct, 100)}%`,
                    backgroundColor: statusColor,
                  }]} />
                </View>

                {/* Action buttons */}
                {!debt.is_settled && (
                  <View style={s.debtActions}>
                    <Pressable
                      style={[s.actionBtn, { backgroundColor: colors.incomeColor + "12" }]}
                      onPress={() => handlePayment(debt)}
                    >
                      <Ionicons name="cash-outline" size={14} color={colors.incomeColor} />
                      <Text style={[s.actionText, { color: colors.incomeColor }]}>
                        {t("debts.recordPayment")}
                      </Text>
                    </Pressable>
                    <Pressable
                      style={[s.actionBtn, { backgroundColor: colors.primary100 }]}
                      onPress={async () => {
                        await updateDebtDB(debt.id, { ...debt, remaining_amount: 0, is_settled: true });
                        appCtx.updateDebtLocal(debt.id, { remaining_amount: 0, is_settled: true });
                        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                      }}
                    >
                      <Ionicons name="checkmark-circle-outline" size={14} color={colors.primary400} />
                      <Text style={[s.actionText, { color: colors.primary400 }]}>
                        {t("debts.settleAll")}
                      </Text>
                    </Pressable>
                  </View>
                )}
              </Pressable>
            );
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Add/Edit Modal */}
      <Modal visible={showModal} animationType="slide" transparent>
        <View style={s.modalOverlay}>
          <View style={s.modalCard}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text style={s.modalTitle}>
                {editingDebt ? t("debts.edit") : t("debts.new")}
              </Text>

              {/* Type selector */}
              <View style={s.typeRow}>
                {["lent", "borrowed"].map((type) => (
                  <Pressable
                    key={type}
                    onPress={() => setFormType(type)}
                    style={[
                      s.typeBtn,
                      formType === type && {
                        backgroundColor: type === "lent" ? colors.incomeColor : colors.expenseColor,
                        borderColor: type === "lent" ? colors.incomeColor : colors.expenseColor,
                      },
                    ]}
                  >
                    <Ionicons
                      name={type === "lent" ? "arrow-up" : "arrow-down"}
                      size={16}
                      color={formType === type ? "#FFF" : colors.gray500}
                    />
                    <Text style={[s.typeBtnText, formType === type && { color: "#FFF" }]}>
                      {t(`debts.${type}Label`)}
                    </Text>
                  </Pressable>
                ))}
              </View>

              <Text style={s.fieldLabel}>{t("debts.personName")}</Text>
              <TextInput style={s.input} value={formName} onChangeText={setFormName}
                placeholder={t("debts.personPlaceholder")} placeholderTextColor={colors.gray500} />

              <Text style={s.fieldLabel}>{t("debts.amount")}</Text>
              <TextInput style={s.input} value={formAmount} onChangeText={setFormAmount}
                keyboardType="decimal-pad" placeholder="0.00" placeholderTextColor={colors.gray500} />

              <Text style={s.fieldLabel}>{t("debts.dueDate")}</Text>
              <TextInput style={s.input} value={formDueDate} onChangeText={setFormDueDate}
                placeholder="2026-12-31" placeholderTextColor={colors.gray500} />

              <Text style={s.fieldLabel}>{t("debts.notes")}</Text>
              <TextInput style={[s.input, { minHeight: 60 }]} value={formNotes} onChangeText={setFormNotes}
                multiline placeholder={t("debts.notesPlaceholder")} placeholderTextColor={colors.gray500} />

              {/* Icon picker */}
              <Text style={s.fieldLabel}>{t("categories.icon")}</Text>
              <View style={s.iconGrid}>
                {ICONS.map((icon) => (
                  <Pressable key={icon} onPress={() => setFormIcon(icon)}
                    style={[s.iconBtn, formIcon === icon && { backgroundColor: formColor + "30", borderColor: formColor }]}>
                    <Ionicons name={icon} size={20} color={formIcon === icon ? formColor : colors.gray500} />
                  </Pressable>
                ))}
              </View>

              {/* Color picker */}
              <Text style={s.fieldLabel}>{t("categories.color")}</Text>
              <View style={s.colorGrid}>
                {COLORS.map((c) => (
                  <Pressable key={c} onPress={() => setFormColor(c)}
                    style={[s.colorDot, { backgroundColor: c }, formColor === c && s.colorDotSelected]}>
                  </Pressable>
                ))}
              </View>

              {/* Buttons */}
              <View style={s.modalBtns}>
                <Pressable style={s.saveBtn} onPress={handleSave}>
                  <Text style={s.saveBtnText}>{editingDebt ? t("common.update") : t("common.add")}</Text>
                </Pressable>
                <Pressable style={s.cancelBtn} onPress={() => setShowModal(false)}>
                  <Text style={[s.cancelBtnText, { color: colors.gray500 }]}>{t("common.cancel")}</Text>
                </Pressable>
                {editingDebt && (
                  <Pressable style={s.deleteBtn} onPress={() => { setShowModal(false); handleDelete(editingDebt); }}>
                    <Ionicons name="trash" size={16} color={colors.expenseColor} />
                    <Text style={[s.cancelBtnText, { color: colors.expenseColor }]}>{t("common.delete")}</Text>
                  </Pressable>
                )}
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.gray100 },
    scroll: { padding: 20, gap: 14 },
    hero: {
      borderRadius: 24, padding: 24, overflow: "hidden",
      elevation: 6, shadowColor: "#F59E0B", shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.3,
    },
    heroDecor1: {
      position: "absolute", top: -20, right: -20, width: 100, height: 100,
      borderRadius: 50, backgroundColor: "rgba(255,255,255,0.1)",
    },
    heroDecor2: {
      position: "absolute", bottom: -15, left: -15, width: 70, height: 70,
      borderRadius: 35, backgroundColor: "rgba(255,255,255,0.06)",
    },
    heroLabel: {
      fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.6)",
      textTransform: "uppercase", letterSpacing: 1,
    },
    heroAmount: {
      fontSize: 36, fontWeight: "800", color: "#FFF", marginVertical: 6,
    },
    heroStats: {
      flexDirection: "row", alignItems: "center", marginTop: 4,
    },
    heroStat: {
      flex: 1, flexDirection: "row", alignItems: "center", gap: 4,
    },
    heroDivider: {
      width: 1, height: 20, backgroundColor: "rgba(255,255,255,0.2)", marginHorizontal: 10,
    },
    heroStatLabel: {
      fontSize: 11, color: "rgba(255,255,255,0.6)", fontWeight: "500",
    },
    heroStatValue: {
      fontSize: 14, fontWeight: "700", color: "#FFF",
    },
    filterRow: {
      flexDirection: "row", backgroundColor: colors.surface, borderRadius: 16, padding: 4, gap: 3,
      borderWidth: 1, borderColor: colors.border,
    },
    filterBtn: {
      flex: 1, paddingVertical: 9, alignItems: "center", borderRadius: 12,
    },
    filterBtnActive: {
      backgroundColor: colors.primary500, elevation: 2,
    },
    filterText: { fontSize: 12, fontWeight: "700", color: colors.gray500 },
    filterTextActive: { color: "#FFF" },
    empty: {
      alignItems: "center", padding: 40, gap: 10, backgroundColor: colors.surface,
      borderRadius: 20, borderWidth: 1, borderColor: colors.border,
    },
    emptyTitle: { fontSize: 16, fontWeight: "700", color: colors.gray700 },
    emptyHint: { fontSize: 13, color: colors.gray500, textAlign: "center" },
    debtCard: {
      backgroundColor: colors.surface, borderRadius: 20, padding: 16,
      borderWidth: 1, borderColor: colors.border, gap: 12,
      elevation: 1, shadowColor: "#000", shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.04,
    },
    debtTop: { flexDirection: "row", alignItems: "center", gap: 12 },
    debtIcon: {
      width: 48, height: 48, borderRadius: 16, justifyContent: "center", alignItems: "center",
    },
    debtInfo: { flex: 1, gap: 4 },
    debtName: { fontSize: 16, fontWeight: "700", color: colors.gray800 },
    debtMeta: { flexDirection: "row", alignItems: "center", gap: 8 },
    typeBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
    typeText: { fontSize: 10, fontWeight: "700" },
    dueText: { fontSize: 11, color: colors.gray500, fontWeight: "500" },
    debtAmounts: { alignItems: "flex-end" },
    debtRemaining: { fontSize: 18, fontWeight: "800" },
    debtTotal: { fontSize: 11, color: colors.gray500, fontWeight: "500" },
    progressTrack: {
      height: 6, backgroundColor: colors.gray100, borderRadius: 3, overflow: "hidden",
    },
    progressFill: { height: "100%", borderRadius: 3 },
    debtActions: { flexDirection: "row", gap: 8 },
    actionBtn: {
      flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
      gap: 5, paddingVertical: 8, borderRadius: 12,
    },
    actionText: { fontSize: 12, fontWeight: "700" },

    // Modal
    modalOverlay: {
      flex: 1, backgroundColor: "rgba(0,0,0,0.5)", justifyContent: "flex-end",
    },
    modalCard: {
      backgroundColor: colors.surface, borderTopLeftRadius: 28, borderTopRightRadius: 28,
      padding: 24, maxHeight: "85%",
    },
    modalTitle: {
      fontSize: 20, fontWeight: "800", color: colors.gray800, marginBottom: 20, textAlign: "center",
    },
    typeRow: { flexDirection: "row", gap: 8, marginBottom: 16 },
    typeBtn: {
      flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6,
      paddingVertical: 12, borderRadius: 14, borderWidth: 1.5, borderColor: colors.border,
    },
    typeBtnText: { fontSize: 14, fontWeight: "700", color: colors.gray500 },
    fieldLabel: {
      fontSize: 12, fontWeight: "700", color: colors.gray500, textTransform: "uppercase",
      letterSpacing: 0.5, marginBottom: 6, marginTop: 12, marginLeft: 4,
    },
    input: {
      backgroundColor: colors.gray100, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12,
      fontSize: 15, color: colors.gray800, borderWidth: 1, borderColor: colors.border,
    },
    iconGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    iconBtn: {
      width: 42, height: 42, borderRadius: 12, justifyContent: "center", alignItems: "center",
      backgroundColor: colors.gray100, borderWidth: 1.5, borderColor: colors.border,
    },
    colorGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
    colorDot: { width: 30, height: 30, borderRadius: 15 },
    colorDotSelected: { borderWidth: 3, borderColor: colors.gray800, transform: [{ scale: 1.15 }] },
    modalBtns: { gap: 10, marginTop: 24, marginBottom: 20 },
    saveBtn: {
      backgroundColor: colors.primary500, borderRadius: 16, paddingVertical: 14, alignItems: "center",
    },
    saveBtnText: { fontSize: 16, fontWeight: "700", color: "#FFF" },
    cancelBtn: {
      borderRadius: 16, paddingVertical: 14, alignItems: "center",
      borderWidth: 1.5, borderColor: colors.border,
    },
    cancelBtnText: { fontSize: 15, fontWeight: "700" },
    deleteBtn: {
      flexDirection: "row", gap: 6, justifyContent: "center", alignItems: "center",
      paddingVertical: 12,
    },
  });
