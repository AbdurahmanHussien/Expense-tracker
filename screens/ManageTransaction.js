import { useLayoutEffect, useContext, useState, useEffect } from "react";
import { View, Text, StyleSheet, Pressable, KeyboardAvoidingView, Platform, Keyboard, Alert, TextInput, Modal } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import IconButton from "../components/UI/IconButton";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import { ScrollView } from "react-native-gesture-handler";

import TransactionForm from "../components/ManageExpense/ExpenseForm";
import {
  insertTransaction,
  updateTransaction as updateTransactionDB,
  deleteTransaction as deleteTransactionDB,
  fetchTagsForTransaction,
  setTagsForTransaction,
  fetchPhotosForTransaction,
  insertPhoto,
  deletePhoto,
  deletePhotosForTransaction,
  fetchSplitsForTransaction,
  setSplitsForTransaction,
  deleteSplitsForTransaction,
  insertTemplate as insertTemplateDB,
} from "../utils/database";
import { notifySpendAlert } from "../utils/notifications";
import { detectDailyAnomaly, detectCategoryAnomaly, detectLargeTransaction } from "../utils/anomalyDetection";
import { evaluateExpenseAlerts, persistExpenseAlertSignals } from "../utils/spendSignals";
import { buildRoastSummary, composeSpendNotification, getAiCoachSettings } from "../utils/roast";
import { getLocalDateString } from "../utils/date";
import { txAmountInEgp } from "../utils/money";
import { categoryLabel } from "../utils/categoryLabel";
import LoadingOverlay from "../components/UI/LoadingOverlay";
import ErrorOverlay from "../components/UI/ErrorOverlay";

function ManageTransaction({ route, navigation }) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState();
  const [keyboardSpace, setKeyboardSpace] = useState(0);
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t, i18n } = useTranslation();

  // Template save modal
  const [showTemplateSave, setShowTemplateSave] = useState(false);
  const [templateName, setTemplateName] = useState("");
  const [pendingTxForTemplate, setPendingTxForTemplate] = useState(null);

  const editedTxId = route.params?.transactionId;
  const initialType = route.params?.initialType;
  const templateData = route.params?.templateData;
  const isEditing = !!editedTxId;
  const appCtx = useContext(AppContext);
  const styles = getStyles(colors);

  const selectedTx = appCtx.transactions.find((tx) => tx.id === editedTxId);

  const defaultValues = selectedTx
    ? selectedTx
    : templateData
      ? templateData
      : initialType
        ? { type: initialType }
        : undefined;

  // Load related data for editing
  const [initialTagIds, setInitialTagIds] = useState([]);
  const [initialPhotos, setInitialPhotos] = useState([]);
  const [initialSplits, setInitialSplits] = useState([]);

  useEffect(() => {
    if (!isEditing) {
      setInitialTagIds([]);
      setInitialPhotos([]);
      setInitialSplits([]);
      return;
    }
    if (!editedTxId) return;
    setInitialTagIds([]);
    setInitialPhotos([]);
    setInitialSplits([]);
    (async () => {
      try {
        const tags = await fetchTagsForTransaction(editedTxId);
        setInitialTagIds(tags.map((t) => t.id));
        const photos = await fetchPhotosForTransaction(editedTxId);
        setInitialPhotos(photos);
        const splits = await fetchSplitsForTransaction(editedTxId);
        setInitialSplits(splits);
      } catch (e) { console.warn("Load related data failed", e); }
    })();
  }, [isEditing, editedTxId]);

  useLayoutEffect(() => {
    const type = selectedTx?.type || templateData?.type || initialType || "expense";
    const titles = {
      expense: isEditing ? t("nav.editExpense") : t("nav.addExpense"),
      income: isEditing ? t("nav.editIncome") : t("nav.addIncome"),
      transfer: isEditing ? t("nav.editTransfer") : t("nav.addTransfer"),
    };
    navigation.setOptions({
      title: titles[type] || (isEditing ? t("nav.editTransaction") : t("nav.addTransaction")),
    });
  }, [navigation, isEditing, selectedTx, initialType, templateData, t]);

  useEffect(() => {
    const showSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow',
      (e) => setKeyboardSpace(e.endCoordinates.height)
    );
    const hideSub = Keyboard.addListener(
      Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide',
      () => setKeyboardSpace(0)
    );

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  function errorHandler() {
    setError(null);
  }

  async function deleteHandler() {
    setIsSubmitting(true);
    try {
      // Clean up related data
      await deletePhotosForTransaction(editedTxId);
      await deleteSplitsForTransaction(editedTxId);
      await setTagsForTransaction(editedTxId, []);
      await deleteTransactionDB(editedTxId);
      appCtx.deleteTransaction(editedTxId);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      navigation.goBack();
    } catch (err) {
      setError(err.message || t("form.failedDelete"));
      setIsSubmitting(false);
    }
  }

  function cancelHandler() {
    navigation.goBack();
  }

  async function confirmHandler(txData, extras = {}) {
    setIsSubmitting(true);
    try {
      const dbData = {
        ...txData,
        date: getLocalDateString(txData.date),
      };

      let newId = editedTxId;
      if (isEditing) {
        await updateTransactionDB(editedTxId, dbData);
        appCtx.updateTransaction(editedTxId, txData);
      } else {
        newId = await insertTransaction(dbData);
        appCtx.addTransaction({ ...txData, id: newId });
      }

      // Save tags (always sync; empty array clears links)
      if (extras.tagIds != null) {
        await setTagsForTransaction(newId, extras.tagIds);
      }

      // Save photos: on edit, remove DB rows the user deleted; keep existing ids; insert new URIs only
      if (extras.photos != null) {
        const list = extras.photos;
        if (isEditing) {
          const before = await fetchPhotosForTransaction(newId);
          const keepIds = new Set(list.filter((p) => p.id).map((p) => p.id));
          for (const row of before) {
            if (!keepIds.has(row.id)) {
              await deletePhoto(row.id);
            }
          }
        }
        for (const photo of list) {
          if (!photo.id) {
            await insertPhoto(newId, photo.photo_uri);
          }
        }
      }

      // Save splits
      if (extras.splits && extras.splits.length > 0) {
        const validSplits = extras.splits.filter((s) => s.person_name?.trim());
        if (validSplits.length > 0) {
          await setSplitsForTransaction(newId, validSplits);
        }
      } else if (isEditing) {
        await deleteSplitsForTransaction(newId);
      }

      // One spend alert for new expenses only. Edits do not notify.
      if (!isEditing && txData.type === "expense") {
        let budgetInput = null;
        if (txData.category_id) {
          const budget = appCtx.budgets.find(b => b.category_id === txData.category_id);
          if (budget && budget.monthly_limit > 0) {
            const currentMonth = txData.date.getMonth();
            const currentYear = txData.date.getFullYear();
            let previousTotal = 0;
            appCtx.transactions.forEach(tx => {
              if (tx.type === "expense" && tx.category_id === txData.category_id) {
                const d = new Date(tx.date);
                if (d.getMonth() === currentMonth && d.getFullYear() === currentYear) {
                  const amountEgp = txAmountInEgp(tx, appCtx.accounts, appCtx.exchangeRate);
                  if (amountEgp == null) return;
                  previousTotal += amountEgp;
                }
              }
            });
            const newAmountEgp = txAmountInEgp(txData, appCtx.accounts, appCtx.exchangeRate);
            budgetInput = {
              previousTotal,
              newTotal: previousTotal + (newAmountEgp == null ? 0 : newAmountEgp),
              limit: budget.monthly_limit,
              categoryId: txData.category_id,
            };
          }
        }

        const dailyAnomaly = detectDailyAnomaly(
          appCtx.transactions,
          txData,
          appCtx.accounts,
          appCtx.exchangeRate
        );

        let categoryAnomaly = null;
        if (txData.category_id) {
          const newAmountEgp = txAmountInEgp(txData, appCtx.accounts, appCtx.exchangeRate);
          if (newAmountEgp != null) {
            categoryAnomaly = detectCategoryAnomaly(
              appCtx.transactions,
              txData.category_id,
              newAmountEgp,
              appCtx.accounts,
              appCtx.exchangeRate
            );
          }
        }

        const largeAnomaly = detectLargeTransaction(
          appCtx.transactions,
          txData,
          appCtx.accounts,
          appCtx.exchangeRate
        );

        try {
          const savedExpense = { ...txData, id: newId };
          const alert = await evaluateExpenseAlerts({
            budget: budgetInput,
            dailyAnomaly,
            categoryAnomaly,
            largeAnomaly,
            categoryId: txData.category_id,
            accounts: appCtx.accounts,
            exchangeRate: appCtx.exchangeRate,
            expense: savedExpense,
          });

          if (alert?.strongest) {
            const cat = appCtx.categories.find((c) => c.id === txData.category_id);
            const catName = cat ? categoryLabel(cat, t) : "";
            const settings = await getAiCoachSettings();
            const amountEgp = txAmountInEgp(savedExpense, appCtx.accounts, appCtx.exchangeRate);
            const summary = buildRoastSummary({
              language: i18n.language,
              amountEgp: amountEgp == null ? undefined : amountEgp,
              category: catName,
              description: savedExpense.description,
              todayTotal: dailyAnomaly?.todayTotal,
              avgDaily: dailyAnomaly?.avgDaily,
              ratio: dailyAnomaly?.ratio != null ? Number(dailyAnomaly.ratio) : undefined,
              categoryMonthTotal: categoryAnomaly?.currentMonthTotal,
              categoryUsual: categoryAnomaly?.avgMonthly,
              budgetLimit: budgetInput?.limit,
              budgetSpent: budgetInput?.newTotal,
              budgetRemaining:
                budgetInput != null ? budgetInput.limit - budgetInput.newTotal : undefined,
              signals: alert.signals,
            });
            const copy = await composeSpendNotification({
              summary,
              apiKey: settings.apiKey,
              enabled: settings.enabled,
              t,
              largeRatio: largeAnomaly?.ratio,
            });
            const sent = await notifySpendAlert({ title: copy.title, body: copy.body });
            if (sent) {
              await persistExpenseAlertSignals(alert.signals);
            }
          }
        } catch (alertError) {
          console.warn("Spend alert failed", alertError);
        }
      }

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

      // After saving, offer template save for new transactions
      if (!isEditing && txData.description?.trim()) {
        setPendingTxForTemplate(txData);
        setTemplateName(txData.description);
        setShowTemplateSave(true);
        setIsSubmitting(false);
        return; // Don't navigate yet
      }

      navigation.goBack();
    } catch (err) {
      setError(err.message || t("form.failedSave"));
      setIsSubmitting(false);
    }
  }

  async function saveAsTemplate() {
    if (!pendingTxForTemplate || !templateName.trim()) {
      setShowTemplateSave(false);
      navigation.goBack();
      return;
    }
    try {
      const tmpl = {
        name: templateName.trim(),
        type: pendingTxForTemplate.type,
        description: pendingTxForTemplate.description,
        amount: pendingTxForTemplate.amount,
        account_id: pendingTxForTemplate.account_id,
        transfer_to_account_id: pendingTxForTemplate.transfer_to_account_id,
        category_id: pendingTxForTemplate.category_id,
        icon: "flash",
        color: "#6366F1",
      };
      const id = await insertTemplateDB(tmpl);
      appCtx.addTemplate({ id, ...tmpl, use_count: 0, created_at: new Date().toISOString() });
    } catch (e) { console.warn("Template save failed", e); }
    setShowTemplateSave(false);
    navigation.goBack();
  }

  if (isSubmitting && !showTemplateSave) {
    return <LoadingOverlay />;
  }
  if (error && !isSubmitting) {
    return <ErrorOverlay message={error} onConfirm={errorHandler} />;
  }

  const gradientColors = isDark
    ? [colors.primary700, colors.gray100]
    : [colors.primary500 + "18", colors.gray100];

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={gradientColors}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.25 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={[
            styles.contentContainer,
            { paddingBottom: keyboardSpace > 0 ? keyboardSpace + 20 : 80 },
            isEditing && { paddingTop: 60 }
          ]}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <TransactionForm
            onCancel={cancelHandler}
            onSubmit={confirmHandler}
            submitButtonLabel={isEditing ? t("common.update") : t("common.add")}
            defaultValues={defaultValues}
            initialTagIds={initialTagIds}
            initialPhotos={initialPhotos}
            initialSplits={initialSplits}
          />

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>

      {isEditing && (
        <View style={styles.floatingDeleteContainer}>
          <Pressable
            style={({ pressed }) => [
              styles.floatingDeleteButton,
              pressed && styles.deleteButtonPressed,
            ]}
            onPress={deleteHandler}
          >
            <Ionicons name="trash" size={22} color="#FFFFFF" />
          </Pressable>
        </View>
      )}

      {/* Template save modal */}
      <Modal visible={showTemplateSave} transparent animationType="fade">
        <View style={styles.templateOverlay}>
          <View style={styles.templateCard}>
            <Ionicons name="flash" size={32} color={colors.accent500} />
            <Text style={styles.templateTitle}>{t("templates.saveTitle")}</Text>
            <Text style={styles.templateSubtitle}>{t("templates.saveSubtitle")}</Text>
            <TextInput
              style={styles.templateInput}
              value={templateName}
              onChangeText={setTemplateName}
              placeholder={t("templates.namePlaceholder")}
              placeholderTextColor={colors.gray500}
            />
            <View style={styles.templateBtns}>
              <Pressable style={styles.templateSaveBtn} onPress={saveAsTemplate}>
                <Ionicons name="bookmark" size={16} color="#FFF" />
                <Text style={styles.templateSaveBtnText}>{t("common.save")}</Text>
              </Pressable>
              <Pressable
                style={styles.templateSkipBtn}
                onPress={() => { setShowTemplateSave(false); navigation.goBack(); }}
              >
                <Text style={[styles.templateSkipText, { color: colors.gray500 }]}>{t("templates.skip")}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

export default ManageTransaction;

const getStyles = (colors) =>
  StyleSheet.create({
    root: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    contentContainer: {
      padding: 20,
      paddingBottom: 80,
    },
    floatingDeleteContainer: {
      position: "absolute",
      top: 5,
      right: 20,
      zIndex: 10,
    },
    floatingDeleteButton: {
      width: 48,
      height: 48,
      borderRadius: 24,
      backgroundColor: colors.error500,
      justifyContent: "center",
      alignItems: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
      shadowRadius: 3.84,
      elevation: 5,
    },
    deleteButtonPressed: {
      opacity: 0.7,
      transform: [{ scale: 0.95 }],
    },
    // Template save modal
    templateOverlay: {
      flex: 1,
      backgroundColor: "rgba(0,0,0,0.45)",
      justifyContent: "center",
      alignItems: "center",
      padding: 24,
    },
    templateCard: {
      backgroundColor: colors.surface,
      borderRadius: 28,
      padding: 28,
      alignItems: "center",
      width: "100%",
      maxWidth: 340,
      gap: 10,
      elevation: 8,
      shadowColor: "#000",
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.15,
    },
    templateTitle: {
      fontSize: 18,
      fontWeight: "800",
      color: colors.gray800,
      textAlign: "center",
    },
    templateSubtitle: {
      fontSize: 13,
      color: colors.gray500,
      textAlign: "center",
      marginBottom: 6,
    },
    templateInput: {
      width: "100%",
      backgroundColor: colors.gray100,
      borderRadius: 14,
      paddingHorizontal: 16,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.gray800,
      borderWidth: 1,
      borderColor: colors.border,
    },
    templateBtns: {
      width: "100%",
      gap: 8,
      marginTop: 6,
    },
    templateSaveBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: colors.primary500,
      borderRadius: 14,
      paddingVertical: 13,
    },
    templateSaveBtnText: {
      fontSize: 15,
      fontWeight: "700",
      color: "#FFF",
    },
    templateSkipBtn: {
      alignItems: "center",
      paddingVertical: 10,
    },
    templateSkipText: {
      fontSize: 14,
      fontWeight: "600",
    },
  });
