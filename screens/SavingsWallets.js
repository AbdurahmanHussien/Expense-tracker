import { useState, useContext, useLayoutEffect, useMemo, useCallback, useEffect } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  Pressable,
  Modal,
  TextInput,
  ScrollView,
  Alert,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as Haptics from "expo-haptics";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import { CURRENCY_SYMBOLS } from "../utils/currency";
import { amountInEgp } from "../utils/money";
import { getLocalDateString, parseLocalDate } from "../utils/date";
import {
  calcGoldValueEgp,
  goldGramPriceEgp,
  KARAT_OPTIONS,
  TROY_OZ_GRAMS,
} from "../utils/goldPrice";

const MANUAL_PRICE_KEY = "goldManualPrice24k";
import {
  insertSavingsWallet,
  updateSavingsWallet,
  deleteSavingsWallet,
  insertWalletTransfer,
  deleteWalletTransfer,
  insertTransaction as insertTransactionDB,
  deleteTransaction as deleteTransactionDB,
  insertGoldAsset,
  updateGoldAsset,
  deleteGoldAsset as deleteGoldAssetDB,
} from "../utils/database";

const ICON_OPTIONS = [
  "wallet", "cash", "card", "diamond", "gift", "home", "car", "airplane",
  "phone-portrait", "laptop", "camera", "musical-notes", "shirt", "bag-handle",
  "book", "school", "fitness", "leaf", "heart", "star",
  "rocket", "flag", "trending-up", "shield",
];

const COLOR_OPTIONS = [
  "#4ECDC4", "#45B7D1", "#3498DB", "#2980B9",
  "#6366F1", "#9B59B6", "#BB8FCE", "#E91E63",
  "#FF6B6B", "#FF8E53", "#FFA07A", "#FFD700",
  "#F7DC6F", "#ADFF2F", "#58D68D", "#ADB5BD",
];

export default function SavingsWallets({ navigation }) {
  const { theme, isDark } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const {
    savingsWallets, addSavingsWallet, updateSavingsWalletLocal, deleteSavingsWalletLocal,
    walletTransfers, addWalletTransfer, deleteWalletTransferLocal,
    goldAssets, addGoldAsset, updateGoldAssetLocal, deleteGoldAssetLocal,
    goldPriceEgpPerOz, goldPriceLoading, goldPriceError, refreshGoldPrice,
    accounts, getAccountBalance, exchangeRate,
    addTransaction, deleteTransaction,
  } = useContext(AppContext);
  const styles = useMemo(() => getStyles(colors), [colors]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t("wallet.title") });
  }, [navigation, t]);

  // Wallet form state
  const [walletModal, setWalletModal] = useState(false);
  const [editingWallet, setEditingWallet] = useState(null);
  const [name, setName] = useState("");
  const [targetAmount, setTargetAmount] = useState("");
  const [selectedIcon, setSelectedIcon] = useState("wallet");
  const [selectedColor, setSelectedColor] = useState("#4ECDC4");
  const [isSaving, setIsSaving] = useState(false);

  // Transfer modal state
  const [transferModal, setTransferModal] = useState(false);
  const [transferWallet, setTransferWallet] = useState(null);
  const [transferType, setTransferType] = useState("deposit");
  const [transferAmount, setTransferAmount] = useState("");
  const [transferAccountId, setTransferAccountId] = useState(null);
  const [transferNotes, setTransferNotes] = useState("");
  const [isTransferring, setIsTransferring] = useState(false);

  // History modal state
  const [historyModal, setHistoryModal] = useState(false);
  const [historyWallet, setHistoryWallet] = useState(null);

  // Gold modal state
  const [goldModal, setGoldModal] = useState(false);
  const [goldWallet, setGoldWallet] = useState(null);
  const [editingGold, setEditingGold] = useState(null);
  const [goldName, setGoldName] = useState("سبيكة");
  const [goldGrams, setGoldGrams] = useState("");
  const [goldKarat, setGoldKarat] = useState(21);
  const [goldDate, setGoldDate] = useState(getLocalDateString());
  const [goldNotes, setGoldNotes] = useState("");
  const [isGoldSaving, setIsGoldSaving] = useState(false);

  // Manual gold price override (24k EGP/gram) — overrides live API price
  const [manualPrice24k, setManualPrice24k] = useState(null); // number or null
  const [manualPriceModal, setManualPriceModal] = useState(false);
  const [manualPriceInput, setManualPriceInput] = useState("");

  // Load persisted manual price on mount
  useEffect(() => {
    AsyncStorage.getItem(MANUAL_PRICE_KEY).then((val) => {
      if (val) setManualPrice24k(parseFloat(val));
    });
  }, []);

  // effectiveGoldEgpPerOz: manual entry takes priority over API price
  const effectiveGoldEgpPerOz = useMemo(() => {
    if (manualPrice24k && manualPrice24k > 0) {
      return manualPrice24k * TROY_OZ_GRAMS; // convert gram price → oz price
    }
    return goldPriceEgpPerOz;
  }, [manualPrice24k, goldPriceEgpPerOz]);

  const isManualPrice = !!(manualPrice24k && manualPrice24k > 0);

  function openManualPriceModal() {
    setManualPriceInput(manualPrice24k ? manualPrice24k.toString() : "");
    setManualPriceModal(true);
  }

  async function saveManualPrice() {
    const val = parseFloat(manualPriceInput);
    if (!isNaN(val) && val > 0) {
      setManualPrice24k(val);
      await AsyncStorage.setItem(MANUAL_PRICE_KEY, val.toString());
    } else {
      // Clear manual override → revert to API price
      setManualPrice24k(null);
      await AsyncStorage.removeItem(MANUAL_PRICE_KEY);
    }
    setManualPriceModal(false);
  }

  async function clearManualPrice() {
    setManualPrice24k(null);
    await AsyncStorage.removeItem(MANUAL_PRICE_KEY);
  }

  const accountCurrencyMap = useMemo(() => {
    const m = {};
    accounts.forEach((a) => { m[a.id] = a.currency || "EGP"; });
    return m;
  }, [accounts]);

  const walletBalances = useMemo(() => {
    const map = {};
    savingsWallets.forEach((w) => { map[w.id] = 0; });
    walletTransfers.forEach((wt) => {
      const cur = accountCurrencyMap[wt.account_id] || "EGP";
      const amtEgp = amountInEgp(wt.amount, cur, exchangeRate);
      if (amtEgp == null) return;
      if (wt.type === "deposit") {
        map[wt.wallet_id] = (map[wt.wallet_id] ?? 0) + amtEgp;
      } else {
        map[wt.wallet_id] = (map[wt.wallet_id] ?? 0) - amtEgp;
      }
    });
    // Add current gold value for each wallet
    if (effectiveGoldEgpPerOz) {
      goldAssets.forEach((ga) => {
        const val = calcGoldValueEgp(ga.grams, ga.karat, effectiveGoldEgpPerOz);
        if (val) map[ga.wallet_id] = (map[ga.wallet_id] ?? 0) + val;
      });
    }
    return map;
  }, [savingsWallets, walletTransfers, accountCurrencyMap, exchangeRate, goldAssets, effectiveGoldEgpPerOz]);

  const totalSaved = useMemo(
    () => Object.values(walletBalances).reduce((s, v) => s + Math.max(v, 0), 0),
    [walletBalances]
  );

  // Per-wallet, per-source-currency deposit breakdown (raw amounts, no conversion)
  const walletInflowByCurrency = useMemo(() => {
    const map = {}; // { [walletId]: { [currency]: totalDeposited } }
    walletTransfers.forEach((wt) => {
      if (wt.type !== "deposit") return;
      const cur = accountCurrencyMap[wt.account_id] || "EGP";
      if (!map[wt.wallet_id]) map[wt.wallet_id] = {};
      map[wt.wallet_id][cur] = (map[wt.wallet_id][cur] || 0) + wt.amount;
    });
    return map;
  }, [walletTransfers, accountCurrencyMap]);

  const gradientColors = isDark
    ? ["#065F46", "#059669", "#10B981"]
    : ["#059669", "#10B981", "#34D399"];

  // ── Wallet CRUD ──

  function openAddWallet() {
    setEditingWallet(null);
    setName("");
    setTargetAmount("");
    setSelectedIcon("wallet");
    setSelectedColor("#4ECDC4");
    setWalletModal(true);
  }

  function openEditWallet(wallet) {
    setEditingWallet(wallet);
    setName(wallet.name);
    setTargetAmount(wallet.target_amount ? wallet.target_amount.toString() : "");
    setSelectedIcon(wallet.icon);
    setSelectedColor(wallet.color);
    setWalletModal(true);
  }

  async function handleSaveWallet() {
    if (!name.trim()) return;
    const tgt = parseFloat(targetAmount) || null;

    setIsSaving(true);
    try {
      if (editingWallet) {
        await updateSavingsWallet(editingWallet.id, {
          name: name.trim(), icon: selectedIcon, color: selectedColor,
          target_amount: tgt,
        });
        updateSavingsWalletLocal(editingWallet.id, {
          name: name.trim(), icon: selectedIcon, color: selectedColor,
          target_amount: tgt,
        });
      } else {
        const id = await insertSavingsWallet({
          name: name.trim(), icon: selectedIcon, color: selectedColor,
          target_amount: tgt,
        });
        addSavingsWallet({
          id, name: name.trim(), icon: selectedIcon, color: selectedColor,
          target_amount: tgt, created_at: new Date().toISOString(),
        });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setWalletModal(false);
    } catch (e) {
      console.error(e);
      Alert.alert(t("common.error"), t("form.failedSave"));
    } finally {
      setIsSaving(false);
    }
  }

  function confirmDeleteWallet(wallet) {
    Alert.alert(
      t("wallet.delete"),
      t("wallet.deleteMsg", { name: wallet.name }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"), style: "destructive",
          onPress: async () => {
            try {
              // Reverse all linked account transactions
              const linked = walletTransfers.filter(wt => wt.wallet_id === wallet.id);
              for (const wt of linked) {
                if (wt.linked_transaction_id) {
                  try {
                    await deleteTransactionDB(wt.linked_transaction_id);
                    deleteTransaction(wt.linked_transaction_id);
                  } catch {}
                }
              }
              // Remove gold assets from context (DB cascade handles table rows)
              goldAssets
                .filter(ga => ga.wallet_id === wallet.id)
                .forEach(ga => deleteGoldAssetLocal(ga.id));
              await deleteSavingsWallet(wallet.id);
              deleteSavingsWalletLocal(wallet.id);
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            } catch (e) {
              console.error(e);
              Alert.alert(t("common.error"), t("form.failedDelete"));
            }
          },
        },
      ]
    );
  }

  // ── Transfer ──

  function openTransfer(wallet, type) {
    setTransferWallet(wallet);
    setTransferType(type);
    setTransferAmount("");
    setTransferAccountId(accounts.length > 0 ? accounts[0].id : null);
    setTransferNotes("");
    setTransferModal(true);
  }

  async function handleTransfer() {
    const amt = parseFloat(transferAmount);
    if (!amt || amt <= 0 || !transferAccountId || !transferWallet) return;

    const srcCurrency = accountCurrencyMap[transferAccountId] || "EGP";
    const amtEgp = amountInEgp(amt, srcCurrency, exchangeRate);
    if (amtEgp == null) {
      Alert.alert(t("common.error"), t("accounts.rateUnavailable"));
      return;
    }

    if (transferType === "withdraw") {
      const walletBal = walletBalances[transferWallet.id] || 0;
      if (amtEgp > walletBal) {
        Alert.alert(t("common.error"), t("wallet.insufficientFunds"));
        return;
      }
    }

    setIsTransferring(true);
    try {
      const today = getLocalDateString();
      const noteText = transferNotes.trim() || null;

      const txData = {
        type: transferType === "deposit" ? "expense" : "income",
        description: `${transferType === "deposit" ? "→" : "←"} ${transferWallet.name}`,
        amount: amt,
        date: today,
        account_id: transferAccountId,
        transfer_to_account_id: null,
        category_id: null,
        received_amount: null,
        notes: noteText,
      };
      const txId = await insertTransactionDB(txData);
      addTransaction({ ...txData, id: txId, date: parseLocalDate(today) });

      const walletData = {
        wallet_id: transferWallet.id,
        account_id: transferAccountId,
        type: transferType,
        amount: amt,
        date: today,
        notes: noteText,
        linked_transaction_id: txId,
      };
      const wtId = await insertWalletTransfer(walletData);
      addWalletTransfer({ ...walletData, id: wtId, created_at: new Date().toISOString() });

      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setTransferModal(false);
    } catch (e) {
      console.error(e);
      Alert.alert(t("common.error"), t("form.failedSave"));
    } finally {
      setIsTransferring(false);
    }
  }

  // ── History ──

  function openHistory(wallet) {
    setHistoryWallet(wallet);
    setHistoryModal(true);
  }

  const historyItems = useMemo(() => {
    if (!historyWallet) return [];
    return walletTransfers
      .filter((wt) => wt.wallet_id === historyWallet.id)
      .sort((a, b) => (b.date > a.date ? 1 : -1));
  }, [historyWallet, walletTransfers]);

  const accountNameMap = useMemo(() => {
    const m = {};
    accounts.forEach((a) => { m[a.id] = a.name; });
    return m;
  }, [accounts]);

  async function handleDeleteTransfer(wt) {
    Alert.alert(
      t("wallet.deleteTransfer"),
      t("wallet.deleteTransferMsg"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"), style: "destructive",
          onPress: async () => {
            try {
              if (wt.linked_transaction_id) {
                await deleteTransactionDB(wt.linked_transaction_id);
                deleteTransaction(wt.linked_transaction_id);
              }
              await deleteWalletTransfer(wt.id);
              deleteWalletTransferLocal(wt.id);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            } catch (e) {
              console.error(e);
            }
          },
        },
      ]
    );
  }

  // ── Gold asset handlers ──

  function openAddGold(wallet) {
    setGoldWallet(wallet);
    setEditingGold(null);
    setGoldName("سبيكة");
    setGoldGrams("");
    setGoldKarat(21);
    setGoldDate(getLocalDateString());
    setGoldNotes("");
    if (!effectiveGoldEgpPerOz && !goldPriceLoading) refreshGoldPrice();
    setGoldModal(true);
  }

  function openEditGold(ga) {
    setGoldWallet(savingsWallets.find(w => w.id === ga.wallet_id));
    setEditingGold(ga);
    setGoldName(ga.name);
    setGoldGrams(ga.grams.toString());
    setGoldKarat(ga.karat);
    setGoldDate(ga.purchase_date);
    setGoldNotes(ga.notes || "");
    setGoldModal(true);
  }

  async function handleSaveGold() {
    const grams = parseFloat(goldGrams);
    if (!grams || grams <= 0 || !goldWallet) return;
    setIsGoldSaving(true);
    try {
      const data = {
        wallet_id: goldWallet.id,
        name: goldName.trim() || "سبيكة",
        grams,
        karat: goldKarat,
        purchase_date: goldDate,
        notes: goldNotes.trim() || null,
      };
      if (editingGold) {
        await updateGoldAsset(editingGold.id, data);
        updateGoldAssetLocal(editingGold.id, data);
      } else {
        const id = await insertGoldAsset(data);
        addGoldAsset({ ...data, id, created_at: new Date().toISOString() });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setGoldModal(false);
    } catch (e) {
      console.error(e);
      Alert.alert(t("common.error"), t("form.failedSave"));
    } finally {
      setIsGoldSaving(false);
    }
  }

  function confirmDeleteGold(ga) {
    Alert.alert(
      t("gold.delete"),
      t("gold.deleteMsg", { name: ga.name }),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"), style: "destructive",
          onPress: async () => {
            try {
              await deleteGoldAssetDB(ga.id);
              deleteGoldAssetLocal(ga.id);
              Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
            } catch (e) { console.error(e); }
          },
        },
      ]
    );
  }

  // ── Render wallet card ──

  function renderWallet({ item }) {
    const balance = walletBalances[item.id] || 0;
    const hasTarget = item.target_amount && item.target_amount > 0;
    const walletGoldAssets = goldAssets.filter((ga) => ga.wallet_id === item.id);
    const percent = hasTarget
      ? Math.min((balance / item.target_amount) * 100, 100)
      : 0;
    const isAchieved = hasTarget && balance >= item.target_amount;

    return (
      <View style={styles.card}>
        <View style={[styles.cardAccent, { backgroundColor: item.color }]} />
        <View style={styles.cardBody}>
          {/* Header */}
          <View style={styles.cardHeader}>
            <View style={styles.cardLeft}>
              <View style={[styles.iconCircle, { backgroundColor: item.color + "22" }]}>
                <Ionicons name={item.icon} size={24} color={item.color} />
              </View>
              <View style={styles.cardTitleBlock}>
                <Text style={styles.walletName} numberOfLines={1}>{item.name}</Text>
                {hasTarget && (
                  <Text style={styles.targetText}>
                    {t("wallet.targetLabel")} {item.target_amount.toFixed(0)}
                  </Text>
                )}
              </View>
            </View>
            <View style={styles.cardActions}>
              <Pressable onPress={() => openHistory(item)} hitSlop={8} style={styles.actionBtn}>
                <Ionicons name="time-outline" size={18} color={colors.gray500} />
              </Pressable>
              <Pressable onPress={() => openEditWallet(item)} hitSlop={8} style={styles.actionBtn}>
                <Ionicons name="create-outline" size={18} color={colors.gray500} />
              </Pressable>
              <Pressable onPress={() => confirmDeleteWallet(item)} hitSlop={8} style={styles.actionBtn}>
                <Ionicons name="trash-outline" size={16} color={colors.error500} />
              </Pressable>
            </View>
          </View>

          {/* Balance */}
          <Text style={[styles.balanceText, { color: item.color }]}>
            {balance.toFixed(2)} <Text style={styles.currencyLabel}>EGP</Text>
          </Text>

          {/* Per-currency deposit breakdown pills */}
          {(() => {
            const inflows = walletInflowByCurrency[item.id] || {};
            const entries = Object.entries(inflows).filter(([, amt]) => amt > 0);
            if (entries.length === 0) return null;
            return (
              <View style={styles.inflowRow}>
                {entries.map(([cur, amt]) => (
                  <View key={cur} style={styles.inflowPill}>
                    <Ionicons name="arrow-down" size={9} color={colors.incomeColor} />
                    <Text style={styles.inflowPillText}>
                      {amt % 1 === 0 ? amt.toFixed(0) : amt.toFixed(2)} {cur}
                    </Text>
                  </View>
                ))}
              </View>
            );
          })()}

          {/* Progress bar */}
          {hasTarget && (
            <View style={styles.barTrack}>
              <View style={[
                styles.barFill,
                { width: `${percent}%`, backgroundColor: isAchieved ? colors.incomeColor : item.color },
              ]} />
            </View>
          )}
          {hasTarget && (
            <Text style={styles.progressLabel}>
              {isAchieved ? t("wallet.achieved") : t("wallet.progress", { percent: percent.toFixed(0) })}
            </Text>
          )}

          {/* Transfer buttons */}
          <View style={styles.transferRow}>
            <Pressable
              style={[styles.transferBtn, { backgroundColor: colors.incomeColor + "15", borderColor: colors.incomeColor + "30" }]}
              onPress={() => openTransfer(item, "deposit")}
            >
              <Ionicons name="arrow-down-circle" size={18} color={colors.incomeColor} />
              <Text style={[styles.transferBtnText, { color: colors.incomeColor }]}>
                {t("wallet.deposit")}
              </Text>
            </Pressable>
            <Pressable
              style={[styles.transferBtn, { backgroundColor: colors.expenseColor + "15", borderColor: colors.expenseColor + "30" }]}
              onPress={() => openTransfer(item, "withdraw")}
            >
              <Ionicons name="arrow-up-circle" size={18} color={colors.expenseColor} />
              <Text style={[styles.transferBtnText, { color: colors.expenseColor }]}>
                {t("wallet.withdraw")}
              </Text>
            </Pressable>
          </View>

          {/* ── Gold Assets Section ── */}
          {walletGoldAssets.length > 0 && (
            <View style={styles.goldSection}>
              <View style={styles.goldSectionHeader}>
                <Ionicons name="shield" size={13} color="#D4AF37" />
                <Text style={styles.goldSectionTitle}>{t("gold.sectionTitle")}</Text>
                {effectiveGoldEgpPerOz && (
                  <Text style={styles.goldPriceChip}>
                    21k ≈ {goldGramPriceEgp(21, effectiveGoldEgpPerOz)?.toFixed(0)} {t("gold.perGram")}
                  </Text>
                )}
              </View>
              {walletGoldAssets.map((ga) => {
                const val = effectiveGoldEgpPerOz
                  ? calcGoldValueEgp(ga.grams, ga.karat, effectiveGoldEgpPerOz)
                  : null;
                return (
                  <Pressable
                    key={ga.id}
                    style={styles.goldRow}
                    onPress={() => openEditGold(ga)}
                    onLongPress={() => confirmDeleteGold(ga)}
                  >
                    <View style={styles.goldRowLeft}>
                      <Text style={styles.goldRowName} numberOfLines={1}>{ga.name}</Text>
                      <Text style={styles.goldRowMeta}>
                        {ga.grams}g · {t("gold.karat", { k: ga.karat })}
                      </Text>
                    </View>
                    <View style={styles.goldRowRight}>
                      {val != null ? (
                        <Text style={styles.goldRowValue}>{val.toFixed(0)} EGP</Text>
                      ) : (
                        <Text style={styles.goldRowValueNA}>{t("gold.priceNA")}</Text>
                      )}
                    </View>
                    <Pressable onPress={() => confirmDeleteGold(ga)} hitSlop={8}>
                      <Ionicons name="close-circle" size={16} color={colors.gray500} />
                    </Pressable>
                  </Pressable>
                );
              })}
            </View>
          )}

          {/* Add Gold button */}
          <Pressable style={styles.addGoldBtn} onPress={() => openAddGold(item)}>
            <Ionicons name="shield" size={14} color="#D4AF37" />
            <Text style={styles.addGoldBtnText}>{t("gold.addGold")}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const isWalletFormValid = name.trim().length > 0;

  return (
    <View style={styles.container}>
      <FlatList
        data={savingsWallets}
        keyExtractor={(item) => item.id.toString()}
        renderItem={renderWallet}
        contentContainerStyle={styles.list}
        ListHeaderComponent={
          <LinearGradient
            colors={gradientColors}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={styles.heroCard}
          >
            <View style={styles.heroDecor1} />
            <View style={styles.heroDecor2} />
            <Ionicons name="wallet" size={28} color="rgba(255,255,255,0.3)" style={{ marginBottom: 6 }} />
            <Text style={styles.heroLabel}>{t("wallet.totalSaved")}</Text>
            <Text style={styles.heroAmount}>{totalSaved.toFixed(2)} EGP</Text>
            <Text style={styles.heroSub}>
              {t("wallet.walletsCount", { count: savingsWallets.length })}
            </Text>
            {/* Gold price indicator */}
            <Pressable style={styles.goldPriceBadge} onPress={openManualPriceModal}>
              <Ionicons name="shield" size={13} color="#D4AF37" />
              {goldPriceLoading && !isManualPrice ? (
                <Text style={styles.goldPriceBadgeText}>{t("gold.fetchingPrice")}</Text>
              ) : effectiveGoldEgpPerOz ? (
                <Text style={styles.goldPriceBadgeText}>
                  {isManualPrice ? "✎ " : ""}{t("gold.karat", { k: 21 })}: {goldGramPriceEgp(21, effectiveGoldEgpPerOz)?.toFixed(0)} EGP/{t("gold.gram")}
                </Text>
              ) : (
                <Text style={styles.goldPriceBadgeText}>{t("gold.tapToSetPrice")}</Text>
              )}
            </Pressable>
          </LinearGradient>
        }
        ListEmptyComponent={
          <View style={styles.emptyContainer}>
            <Ionicons name="wallet-outline" size={54} color={colors.gray500} style={{ marginBottom: 12 }} />
            <Text style={styles.emptyTitle}>{t("wallet.noWallets")}</Text>
            <Text style={styles.emptyHint}>{t("wallet.noWalletsHint")}</Text>
          </View>
        }
      />

      {/* FAB */}
      <Pressable style={styles.fab} onPress={openAddWallet}>
        <Ionicons name="add-circle" size={22} color="white" />
        <Text style={styles.fabText}>{t("wallet.addWallet")}</Text>
      </Pressable>

      {/* ── Add/Edit Wallet Modal ── */}
      <Modal visible={walletModal} transparent animationType="slide" onRequestClose={() => setWalletModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setWalletModal(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {editingWallet ? t("wallet.editWallet") : t("wallet.newWallet")}
            </Text>
            <ScrollView showsVerticalScrollIndicator={false}>
              <TextInput
                style={styles.input}
                placeholder={t("wallet.namePlaceholder")}
                placeholderTextColor={colors.gray500}
                value={name}
                onChangeText={setName}
                maxLength={40}
              />
              <Text style={styles.label}>{t("wallet.targetOptional")}</Text>
              <TextInput
                style={styles.input}
                placeholder="5000"
                placeholderTextColor={colors.gray500}
                value={targetAmount}
                onChangeText={setTargetAmount}
                keyboardType="numeric"
              />
              <Text style={styles.label}>{t("categories.icon")}</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.iconScroll}>
                {ICON_OPTIONS.map((icon) => (
                  <Pressable
                    key={icon}
                    onPress={() => setSelectedIcon(icon)}
                    style={[
                      styles.iconOption,
                      selectedIcon === icon && { backgroundColor: selectedColor + "44", borderColor: selectedColor },
                    ]}
                  >
                    <Ionicons name={icon} size={22} color={selectedIcon === icon ? selectedColor : colors.gray500} />
                  </Pressable>
                ))}
              </ScrollView>
              <Text style={styles.label}>{t("categories.color")}</Text>
              <View style={styles.colorGrid}>
                {COLOR_OPTIONS.map((color) => (
                  <Pressable
                    key={color}
                    onPress={() => setSelectedColor(color)}
                    style={[
                      styles.colorDot, { backgroundColor: color },
                      selectedColor === color && styles.colorDotSelected,
                    ]}
                  >
                    {selectedColor === color && <Ionicons name="checkmark" size={14} color="white" />}
                  </Pressable>
                ))}
              </View>
            </ScrollView>
            <View style={styles.modalButtons}>
              <Pressable style={styles.cancelBtn} onPress={() => setWalletModal(false)}>
                <Text style={styles.cancelBtnText}>{t("common.cancel")}</Text>
              </Pressable>
              <Pressable
                style={[styles.saveBtn, (!isWalletFormValid || isSaving) && { opacity: 0.5 }]}
                onPress={handleSaveWallet}
                disabled={!isWalletFormValid || isSaving}
              >
                <Text style={styles.saveBtnText}>{t("common.save")}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Transfer Modal ── */}
      <Modal visible={transferModal} transparent animationType="slide" onRequestClose={() => setTransferModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setTransferModal(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {transferType === "deposit" ? t("wallet.depositTo") : t("wallet.withdrawFrom")}
              {" "}{transferWallet?.name}
            </Text>

            {/* Amount row with live currency badge */}
            {(() => {
              const activeCur = accountCurrencyMap[transferAccountId] || "EGP";
              const enteredAmt = parseFloat(transferAmount);
              const egpEquiv = activeCur !== "EGP" && enteredAmt > 0 && exchangeRate
                ? amountInEgp(enteredAmt, activeCur, exchangeRate)
                : null;
              return (
                <>
                  <View style={styles.amountLabelRow}>
                    <Text style={styles.label}>{t("form.amount")}</Text>
                    <View style={[styles.currencyBadge, {
                      backgroundColor: (transferType === "deposit" ? colors.incomeColor : colors.expenseColor) + "18",
                      borderColor: (transferType === "deposit" ? colors.incomeColor : colors.expenseColor) + "40",
                    }]}>
                      <Text style={[styles.currencyBadgeText, {
                        color: transferType === "deposit" ? colors.incomeColor : colors.expenseColor,
                      }]}>
                        {CURRENCY_SYMBOLS[activeCur] || activeCur} {activeCur}
                      </Text>
                    </View>
                  </View>
                  <TextInput
                    style={styles.input}
                    placeholder="0.00"
                    placeholderTextColor={colors.gray500}
                    value={transferAmount}
                    onChangeText={setTransferAmount}
                    keyboardType="numeric"
                    autoFocus
                  />
                  {egpEquiv != null && (
                    <View style={styles.egpEquivBar}>
                      <Ionicons name="swap-horizontal" size={13} color={colors.gray500} />
                      <Text style={styles.egpEquivText}>≈ {egpEquiv.toFixed(0)} EGP</Text>
                    </View>
                  )}
                </>
              );
            })()}

            <Text style={styles.label}>
              {transferType === "deposit" ? t("wallet.fromAccount") : t("wallet.toAccount")}
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 16 }}>
              {accounts.map((acc) => {
                const active = transferAccountId === acc.id;
                const cur = acc.currency || "EGP";
                const bal = getAccountBalance(acc.id);
                return (
                  <Pressable
                    key={acc.id}
                    style={[styles.accountChip, active && styles.accountChipActive]}
                    onPress={() => setTransferAccountId(acc.id)}
                  >
                    <Ionicons
                      name="wallet-outline"
                      size={14}
                      color={active ? "#FFF" : colors.gray500}
                    />
                    <View>
                      <Text style={[styles.accountChipText, active && { color: "#FFF" }]}>
                        {acc.name}
                      </Text>
                      <Text style={[styles.accountChipBal, active && { color: "rgba(255,255,255,0.7)" }]}>
                        {bal.toFixed(0)} {CURRENCY_SYMBOLS[cur] || cur}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </ScrollView>

            <Text style={styles.label}>{t("wallet.notesOptional")}</Text>
            <TextInput
              style={styles.input}
              placeholder={t("wallet.notesPlaceholder")}
              placeholderTextColor={colors.gray500}
              value={transferNotes}
              onChangeText={setTransferNotes}
            />

            {/* Summary bar before confirm */}
            {parseFloat(transferAmount) > 0 && (() => {
              const activeCur = accountCurrencyMap[transferAccountId] || "EGP";
              const amt = parseFloat(transferAmount);
              const isDeposit = transferType === "deposit";
              const color = isDeposit ? colors.incomeColor : colors.expenseColor;
              const walletBal = walletBalances[transferWallet?.id] || 0;
              const amtEgp = amountInEgp(amt, activeCur, exchangeRate);
              if (amtEgp == null) return null;
              const newBal = isDeposit ? walletBal + amtEgp : walletBal - amtEgp;
              return (
                <View style={[styles.summaryBar, { borderColor: color + "30", backgroundColor: color + "0D" }]}>
                  <View style={styles.summaryRow}>
                    <Text style={[styles.summaryLabel, { color }]}>
                      {isDeposit ? "↓ Depositing" : "↑ Withdrawing"}
                    </Text>
                    <Text style={[styles.summaryValue, { color }]}>
                      {amt % 1 === 0 ? amt.toFixed(0) : amt.toFixed(2)} {activeCur}
                      {activeCur !== "EGP" && amtEgp ? `  ≈ ${amtEgp.toFixed(0)} EGP` : ""}
                    </Text>
                  </View>
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryLabel}>New wallet balance</Text>
                    <Text style={[styles.summaryValue, { color: newBal >= 0 ? colors.incomeColor : colors.expenseColor }]}>
                      {Math.max(newBal, 0).toFixed(0)} EGP
                    </Text>
                  </View>
                </View>
              );
            })()}

            <View style={styles.modalButtons}>
              <Pressable style={styles.cancelBtn} onPress={() => setTransferModal(false)}>
                <Text style={styles.cancelBtnText}>{t("common.cancel")}</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.saveBtn,
                  { backgroundColor: transferType === "deposit" ? colors.incomeColor : colors.expenseColor },
                  (!parseFloat(transferAmount) || isTransferring) && { opacity: 0.5 },
                ]}
                onPress={handleTransfer}
                disabled={!parseFloat(transferAmount) || isTransferring}
              >
                <Text style={styles.saveBtnText}>
                  {transferType === "deposit" ? t("wallet.deposit") : t("wallet.withdraw")}
                </Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── History Modal ── */}
      <Modal visible={historyModal} transparent animationType="slide" onRequestClose={() => setHistoryModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setHistoryModal(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {historyWallet?.name} — {t("wallet.history")}
            </Text>
            {/* Net summary stats */}
            {historyItems.length > 0 && (() => {
              let totalDepositedEgp = 0, totalWithdrawnEgp = 0;
              historyItems.forEach(wt => {
                const cur = accountCurrencyMap[wt.account_id] || "EGP";
                const egp = amountInEgp(wt.amount, cur, exchangeRate);
                if (egp == null) return;
                if (wt.type === "deposit") totalDepositedEgp += egp;
                else totalWithdrawnEgp += egp;
              });
              return (
                <View style={styles.historyStats}>
                  <View style={styles.historyStatItem}>
                    <Ionicons name="arrow-down-circle" size={14} color={colors.incomeColor} />
                    <Text style={[styles.historyStatVal, { color: colors.incomeColor }]}>
                      +{totalDepositedEgp.toFixed(0)} EGP
                    </Text>
                  </View>
                  <View style={[styles.historyStatDivider]} />
                  <View style={styles.historyStatItem}>
                    <Ionicons name="arrow-up-circle" size={14} color={colors.expenseColor} />
                    <Text style={[styles.historyStatVal, { color: colors.expenseColor }]}>
                      -{totalWithdrawnEgp.toFixed(0)} EGP
                    </Text>
                  </View>
                  <View style={styles.historyStatDivider} />
                  <View style={styles.historyStatItem}>
                    <Text style={styles.historyStatLabel}>Net</Text>
                    <Text style={[styles.historyStatVal, {
                      color: totalDepositedEgp - totalWithdrawnEgp >= 0 ? colors.incomeColor : colors.expenseColor
                    }]}>
                      {(totalDepositedEgp - totalWithdrawnEgp).toFixed(0)} EGP
                    </Text>
                  </View>
                </View>
              );
            })()}

            {historyItems.length === 0 ? (
              <View style={styles.emptyHistory}>
                <Ionicons name="document-text-outline" size={36} color={colors.gray500} />
                <Text style={styles.emptyHistoryText}>{t("wallet.noHistory")}</Text>
              </View>
            ) : (
              <FlatList
                data={historyItems}
                keyExtractor={(item) => item.id.toString()}
                style={{ maxHeight: 400 }}
                renderItem={({ item }) => {
                  const isDeposit = item.type === "deposit";
                  return (
                    <View style={styles.historyItem}>
                      <View style={[
                        styles.historyIcon,
                        { backgroundColor: (isDeposit ? colors.incomeColor : colors.expenseColor) + "15" },
                      ]}>
                        <Ionicons
                          name={isDeposit ? "arrow-down-circle" : "arrow-up-circle"}
                          size={20}
                          color={isDeposit ? colors.incomeColor : colors.expenseColor}
                        />
                      </View>
                      <View style={styles.historyInfo}>
                        <Text style={styles.historyType}>
                          {isDeposit ? t("wallet.deposit") : t("wallet.withdraw")}
                        </Text>
                        <Text style={styles.historyDate}>
                          {item.date} · {accountNameMap[item.account_id] || "—"}
                        </Text>
                        {item.notes ? (
                          <Text style={styles.historyNotes} numberOfLines={1}>{item.notes}</Text>
                        ) : null}
                      </View>
                      <View style={{ alignItems: "flex-end" }}>
                        <Text style={[
                          styles.historyAmount,
                          { color: isDeposit ? colors.incomeColor : colors.expenseColor },
                        ]}>
                          {isDeposit ? "+" : "-"}{item.amount.toFixed(2)} {CURRENCY_SYMBOLS[accountCurrencyMap[item.account_id]] || "EGP"}
                        </Text>
                        {(() => {
                          const cur = accountCurrencyMap[item.account_id] || "EGP";
                          if (cur === "EGP" || !exchangeRate) return null;
                          const egp = amountInEgp(item.amount, cur, exchangeRate);
                          if (egp == null) return null;
                          return (
                            <Text style={styles.historyEgpEquiv}>
                              ≈ {egp.toFixed(0)} EGP
                            </Text>
                          );
                        })()}
                      </View>
                      <Pressable onPress={() => handleDeleteTransfer(item)} hitSlop={8}>
                        <Ionicons name="close-circle" size={18} color={colors.gray500} />
                      </Pressable>
                    </View>
                  );
                }}
              />
            )}
            <Pressable style={[styles.saveBtn, { marginTop: 16 }]} onPress={() => setHistoryModal(false)}>
              <Text style={styles.saveBtnText}>{t("common.ok")}</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Gold Asset Modal ── */}
      <Modal visible={goldModal} transparent animationType="slide" onRequestClose={() => setGoldModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setGoldModal(false)}>
          <Pressable style={styles.modalCard} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {editingGold ? t("gold.editGold") : t("gold.addGold")}
            </Text>
            <ScrollView showsVerticalScrollIndicator={false}>

              {/* Gold price info bar */}
              <View style={styles.goldPriceInfoBar}>
                <Pressable
                  style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 6 }}
                  onPress={() => !goldPriceLoading && !isManualPrice && refreshGoldPrice()}
                >
                  <Ionicons name="shield" size={16} color="#D4AF37" />
                  {goldPriceLoading && !isManualPrice ? (
                    <Text style={styles.goldPriceInfoText}>{t("gold.fetchingPrice")}</Text>
                  ) : effectiveGoldEgpPerOz ? (
                    <Text style={styles.goldPriceInfoText} numberOfLines={1}>
                      {isManualPrice ? `✎ ${t("gold.manualPrice")}  ` : ""}{KARAT_OPTIONS.map(k =>
                        `${t("gold.karat", { k })}: ${goldGramPriceEgp(k, effectiveGoldEgpPerOz)?.toFixed(0)}`
                      ).join("  ·  ")} {t("gold.perGram")}
                    </Text>
                  ) : (
                    <Text style={styles.goldPriceInfoText}>{t("gold.tapToSetPrice")}</Text>
                  )}
                  {!goldPriceLoading && !isManualPrice && <Ionicons name="refresh-outline" size={14} color="#D4AF37" />}
                </Pressable>
                <Pressable onPress={openManualPriceModal} hitSlop={8} style={styles.goldPriceEditBtn}>
                  <Ionicons name="create-outline" size={16} color="#D4AF37" />
                </Pressable>
              </View>

              {/* Name */}
              <Text style={styles.label}>{t("gold.assetName")}</Text>
              <TextInput
                style={styles.input}
                placeholder="سبيكة"
                placeholderTextColor={colors.gray500}
                value={goldName}
                onChangeText={setGoldName}
                maxLength={40}
              />

              {/* Grams */}
              <Text style={styles.label}>{t("gold.grams")}</Text>
              <TextInput
                style={styles.input}
                placeholder="10"
                placeholderTextColor={colors.gray500}
                value={goldGrams}
                onChangeText={setGoldGrams}
                keyboardType="numeric"
              />

              {/* Live estimated value */}
              {effectiveGoldEgpPerOz && parseFloat(goldGrams) > 0 && (
                <View style={styles.goldEstimate}>
                  <Ionicons name="trending-up" size={14} color={colors.incomeColor} />
                  <Text style={styles.goldEstimateText}>
                    {t("gold.currentValue")}: {calcGoldValueEgp(parseFloat(goldGrams), goldKarat, effectiveGoldEgpPerOz)?.toFixed(0)} EGP
                  </Text>
                </View>
              )}

              {/* Karat selector */}
              <Text style={styles.label}>{t("gold.karatLabel")}</Text>
              <View style={styles.karatRow}>
                {KARAT_OPTIONS.map((k) => (
                  <Pressable
                    key={k}
                    style={[styles.karatChip, goldKarat === k && styles.karatChipActive]}
                    onPress={() => setGoldKarat(k)}
                  >
                    <Text style={[styles.karatChipText, goldKarat === k && { color: "#FFF" }]}>
                      {t("gold.karat", { k })}
                    </Text>
                    {effectiveGoldEgpPerOz && (
                      <Text style={[styles.karatChipSub, goldKarat === k && { color: "rgba(255,255,255,0.8)" }]}>
                        {goldGramPriceEgp(k, effectiveGoldEgpPerOz)?.toFixed(0)}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>

              {/* Purchase date */}
              <Text style={styles.label}>{t("gold.purchaseDate")}</Text>
              <TextInput
                style={styles.input}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={colors.gray500}
                value={goldDate}
                onChangeText={setGoldDate}
              />

              {/* Notes */}
              <Text style={styles.label}>{t("gold.notes")}</Text>
              <TextInput
                style={styles.input}
                placeholder={t("gold.notesPlaceholder")}
                placeholderTextColor={colors.gray500}
                value={goldNotes}
                onChangeText={setGoldNotes}
              />

            </ScrollView>

            <View style={styles.modalButtons}>
              <Pressable style={styles.cancelBtn} onPress={() => setGoldModal(false)}>
                <Text style={styles.cancelBtnText}>{t("common.cancel")}</Text>
              </Pressable>
              <Pressable
                style={[
                  styles.saveBtn,
                  { backgroundColor: "#D4AF37" },
                  (!parseFloat(goldGrams) || isGoldSaving) && { opacity: 0.5 },
                ]}
                onPress={handleSaveGold}
                disabled={!parseFloat(goldGrams) || isGoldSaving}
              >
                <Text style={styles.saveBtnText}>{t("common.save")}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* ── Manual Gold Price Modal ── */}
      <Modal visible={manualPriceModal} transparent animationType="fade" onRequestClose={() => setManualPriceModal(false)}>
        <Pressable style={styles.overlay} onPress={() => setManualPriceModal(false)}>
          <Pressable style={[styles.modalCard, { paddingBottom: 24 }]} onPress={() => {}}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Ionicons name="shield" size={20} color="#D4AF37" />
              <Text style={styles.modalTitle}>{t("gold.setPriceTitle")}</Text>
            </View>
            <Text style={[styles.label, { marginBottom: 12 }]}>{t("gold.setPriceHint")}</Text>

            <Text style={styles.label}>{t("gold.price24kLabel")}</Text>
            <TextInput
              style={styles.input}
              placeholder="8057"
              placeholderTextColor={colors.gray500}
              value={manualPriceInput}
              onChangeText={setManualPriceInput}
              keyboardType="numeric"
              autoFocus
            />

            {/* Preview all karats */}
            {parseFloat(manualPriceInput) > 0 && (
              <View style={styles.manualPreview}>
                {KARAT_OPTIONS.map((k) => {
                  const ozPrice = parseFloat(manualPriceInput) * TROY_OZ_GRAMS;
                  return (
                    <View key={k} style={styles.manualPreviewRow}>
                      <Text style={styles.manualPreviewKarat}>{t("gold.karat", { k })}</Text>
                      <Text style={styles.manualPreviewPrice}>
                        {goldGramPriceEgp(k, ozPrice)?.toFixed(0)} {t("gold.perGram")}
                      </Text>
                    </View>
                  );
                })}
              </View>
            )}

            <View style={styles.modalButtons}>
              {isManualPrice && (
                <Pressable style={[styles.cancelBtn, { flex: 1 }]} onPress={() => { clearManualPrice(); setManualPriceModal(false); }}>
                  <Text style={styles.cancelBtnText}>{t("gold.useAutoPrice")}</Text>
                </Pressable>
              )}
              <Pressable style={[styles.saveBtn, { flex: 1, backgroundColor: "#D4AF37" }]} onPress={saveManualPrice}>
                <Text style={styles.saveBtnText}>{t("common.save")}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.gray100 },
    list: { padding: 16, paddingBottom: 110 },

    // Hero
    heroCard: {
      borderRadius: 24, padding: 24, marginBottom: 16,
      alignItems: "center", overflow: "hidden",
      elevation: 8, shadowColor: "#059669",
      shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, shadowOpacity: 0.35,
    },
    heroDecor1: {
      position: "absolute", top: -30, right: -30,
      width: 120, height: 120, borderRadius: 60,
      backgroundColor: "rgba(255,255,255,0.06)",
    },
    heroDecor2: {
      position: "absolute", bottom: -20, left: -20,
      width: 80, height: 80, borderRadius: 40,
      backgroundColor: "rgba(255,255,255,0.04)",
    },
    heroLabel: {
      fontSize: 11, fontWeight: "600", color: "rgba(255,255,255,0.6)",
      textTransform: "uppercase", letterSpacing: 1.1, marginBottom: 4,
    },
    heroAmount: {
      fontSize: 34, fontWeight: "800", color: "#FFFFFF",
      letterSpacing: -0.5, marginBottom: 6,
    },
    heroSub: {
      fontSize: 12, color: "rgba(255,255,255,0.5)", fontWeight: "500",
    },

    // Wallet card
    card: {
      flexDirection: "row", backgroundColor: colors.surface,
      borderRadius: 20, marginBottom: 12, borderWidth: 1,
      borderColor: colors.border, overflow: "hidden",
      elevation: 2, shadowColor: "#000",
      shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05,
    },
    cardAccent: { width: 5 },
    cardBody: { flex: 1, padding: 16 },
    cardHeader: {
      flexDirection: "row", alignItems: "center",
      justifyContent: "space-between", marginBottom: 10,
    },
    cardLeft: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
    iconCircle: {
      width: 46, height: 46, borderRadius: 15,
      justifyContent: "center", alignItems: "center",
    },
    cardTitleBlock: { flex: 1 },
    walletName: {
      fontSize: 16, fontWeight: "700",
      color: colors.gray800, letterSpacing: -0.2,
    },
    targetText: { fontSize: 11, color: colors.gray500, marginTop: 2, fontWeight: "500" },
    cardActions: { flexDirection: "row", gap: 6 },
    actionBtn: { padding: 4 },

    balanceText: {
      fontSize: 28, fontWeight: "800",
      letterSpacing: -0.5, marginBottom: 10,
    },
    currencyLabel: {
      fontSize: 14, fontWeight: "600",
    },

    // Per-currency deposit breakdown pills
    inflowRow: {
      flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 2, marginBottom: 8,
    },
    inflowPill: {
      flexDirection: "row", alignItems: "center", gap: 3,
      backgroundColor: colors.incomeColor + "18",
      borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3,
      borderWidth: 1, borderColor: colors.incomeColor + "33",
    },
    inflowPillText: {
      fontSize: 10, fontWeight: "700", color: colors.incomeColor,
    },

    barTrack: {
      height: 8, backgroundColor: colors.primary50,
      borderRadius: 4, overflow: "hidden", marginBottom: 6,
    },
    barFill: { height: 8, borderRadius: 4 },
    progressLabel: {
      fontSize: 11, fontWeight: "600", color: colors.gray500, marginBottom: 12,
    },

    transferRow: { flexDirection: "row", gap: 10 },
    transferBtn: {
      flex: 1, flexDirection: "row", alignItems: "center",
      justifyContent: "center", gap: 6,
      paddingVertical: 12, borderRadius: 14,
      borderWidth: 1,
    },
    transferBtnText: { fontSize: 13, fontWeight: "700" },

    // Empty state
    emptyContainer: {
      flex: 1, alignItems: "center", justifyContent: "center",
      paddingTop: 40, paddingHorizontal: 32,
    },
    emptyTitle: {
      fontSize: 18, fontWeight: "700",
      color: colors.gray700, marginBottom: 8, textAlign: "center",
    },
    emptyHint: {
      fontSize: 13, color: colors.gray500,
      textAlign: "center", lineHeight: 20,
    },

    // FAB
    fab: {
      position: "absolute", bottom: 24, left: 24, right: 24,
      backgroundColor: "#059669", borderRadius: 20,
      flexDirection: "row", alignItems: "center",
      justifyContent: "center", gap: 8, paddingVertical: 16,
      elevation: 8, shadowColor: "#059669",
      shadowRadius: 16, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.35,
    },
    fabText: { color: "white", fontSize: 16, fontWeight: "700" },

    // Modal shared
    overlay: {
      flex: 1, backgroundColor: "rgba(0,0,0,0.55)",
      justifyContent: "flex-end",
    },
    modalCard: {
      backgroundColor: colors.surfaceElevated,
      borderTopLeftRadius: 32, borderTopRightRadius: 32,
      padding: 24, paddingBottom: 40, maxHeight: "92%",
    },
    modalTitle: {
      fontSize: 20, fontWeight: "700", color: colors.gray800,
      marginBottom: 20, textAlign: "center",
    },
    label: {
      fontSize: 12, fontWeight: "700", color: colors.gray500,
      textTransform: "uppercase", letterSpacing: 0.8, marginBottom: 10,
    },
    input: {
      backgroundColor: colors.surface, borderRadius: 16,
      borderWidth: 1.5, borderColor: colors.border,
      padding: 14, fontSize: 16, color: colors.gray800, marginBottom: 18,
    },
    iconScroll: { marginBottom: 20 },
    iconOption: {
      width: 44, height: 44, borderRadius: 12,
      justifyContent: "center", alignItems: "center",
      marginRight: 8, borderWidth: 1.5, borderColor: "transparent",
      backgroundColor: colors.surface,
    },
    colorGrid: { flexDirection: "row", flexWrap: "wrap", gap: 10, marginBottom: 20 },
    colorDot: {
      width: 32, height: 32, borderRadius: 16,
      justifyContent: "center", alignItems: "center",
    },
    colorDotSelected: {
      borderWidth: 3, borderColor: "white",
      elevation: 4, shadowColor: "#000",
      shadowRadius: 4, shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3,
    },

    // Account chips
    accountChip: {
      flexDirection: "row", alignItems: "center", gap: 6,
      paddingHorizontal: 14, paddingVertical: 10,
      borderRadius: 14, backgroundColor: colors.surface,
      borderWidth: 1.5, borderColor: colors.border, marginRight: 8,
    },
    accountChipActive: {
      backgroundColor: colors.primary500, borderColor: colors.primary500,
    },
    accountChipText: {
      fontSize: 13, fontWeight: "700", color: colors.gray500,
    },
    accountChipBal: {
      fontSize: 10, fontWeight: "600", color: colors.gray500, marginTop: 2,
    },

    // Transfer modal — amount row
    amountLabelRow: {
      flexDirection: "row", alignItems: "center",
      justifyContent: "space-between", marginBottom: 10,
    },
    currencyBadge: {
      flexDirection: "row", alignItems: "center",
      paddingHorizontal: 10, paddingVertical: 4,
      borderRadius: 10, borderWidth: 1,
    },
    currencyBadgeText: { fontSize: 11, fontWeight: "800" },

    // EGP equivalent hint below foreign-currency input
    egpEquivBar: {
      flexDirection: "row", alignItems: "center", gap: 5,
      marginTop: -12, marginBottom: 16, paddingHorizontal: 4,
    },
    egpEquivText: { fontSize: 12, color: colors.gray500, fontWeight: "600" },

    // Pre-confirm summary bar
    summaryBar: {
      borderRadius: 14, borderWidth: 1,
      padding: 12, marginBottom: 14, gap: 6,
    },
    summaryRow: {
      flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    },
    summaryLabel: { fontSize: 12, fontWeight: "600", color: colors.gray500 },
    summaryValue: { fontSize: 13, fontWeight: "800" },

    // History modal — net stats header
    historyStats: {
      flexDirection: "row", alignItems: "center",
      backgroundColor: colors.surface, borderRadius: 14,
      padding: 12, marginBottom: 12, borderWidth: 1, borderColor: colors.border,
    },
    historyStatItem: { flex: 1, alignItems: "center", gap: 3 },
    historyStatDivider: { width: 1, height: 28, backgroundColor: colors.border },
    historyStatVal: { fontSize: 12, fontWeight: "800" },
    historyStatLabel: { fontSize: 11, fontWeight: "600", color: colors.gray500 },

    // History row — EGP equivalent sub-text
    historyEgpEquiv: {
      fontSize: 10, fontWeight: "600", color: colors.gray500, marginTop: 2,
    },

    // Modal buttons
    modalButtons: { flexDirection: "row", gap: 12, marginTop: 4 },
    cancelBtn: {
      flex: 1, padding: 16, borderRadius: 16, alignItems: "center",
      backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    },
    cancelBtnText: { color: colors.gray500, fontWeight: "700", fontSize: 15 },
    saveBtn: {
      flex: 1, padding: 16, borderRadius: 16, alignItems: "center",
      backgroundColor: colors.primary500,
      elevation: 3, shadowColor: colors.primary500,
      shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.3,
    },
    saveBtnText: { color: "white", fontWeight: "700", fontSize: 15 },

    // History
    emptyHistory: {
      alignItems: "center", paddingVertical: 32, gap: 10,
    },
    emptyHistoryText: { fontSize: 14, color: colors.gray500, fontWeight: "600" },
    historyItem: {
      flexDirection: "row", alignItems: "center", gap: 10,
      paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.border,
    },
    historyIcon: {
      width: 40, height: 40, borderRadius: 12,
      justifyContent: "center", alignItems: "center",
    },
    historyInfo: { flex: 1 },
    historyType: { fontSize: 13, fontWeight: "700", color: colors.gray800 },
    historyDate: { fontSize: 11, color: colors.gray500, marginTop: 2 },
    historyNotes: { fontSize: 11, color: colors.gray500, marginTop: 1, fontStyle: "italic" },
    historyAmount: { fontSize: 15, fontWeight: "800", marginRight: 8 },

    // Hero gold price badge
    goldPriceBadge: {
      flexDirection: "row", alignItems: "center", gap: 5, marginTop: 10,
      backgroundColor: "rgba(212,175,55,0.2)", borderWidth: 1,
      borderColor: "rgba(212,175,55,0.4)", borderRadius: 20,
      paddingHorizontal: 12, paddingVertical: 6,
    },
    goldPriceBadgeText: { fontSize: 12, color: "#F5E27D", fontWeight: "600" },

    // Gold section in card
    goldSection: {
      marginTop: 12, borderTopWidth: 1, borderTopColor: colors.border,
      paddingTop: 10,
    },
    goldSectionHeader: {
      flexDirection: "row", alignItems: "center", gap: 5, marginBottom: 6,
    },
    goldSectionTitle: {
      fontSize: 12, fontWeight: "700", color: "#D4AF37",
      textTransform: "uppercase", letterSpacing: 0.6, flex: 1,
    },
    goldPriceChip: {
      fontSize: 10, fontWeight: "600", color: "#D4AF37",
      backgroundColor: "#D4AF3715", paddingHorizontal: 8, paddingVertical: 3,
      borderRadius: 8,
    },
    goldRow: {
      flexDirection: "row", alignItems: "center", gap: 8,
      paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border + "80",
    },
    goldRowLeft: { flex: 1 },
    goldRowName: { fontSize: 13, fontWeight: "700", color: colors.gray800 },
    goldRowMeta: { fontSize: 11, color: colors.gray500, marginTop: 2 },
    goldRowRight: { alignItems: "flex-end" },
    goldRowValue: { fontSize: 13, fontWeight: "800", color: "#D4AF37" },
    goldRowValueNA: { fontSize: 12, color: colors.gray500, fontStyle: "italic" },

    addGoldBtn: {
      flexDirection: "row", alignItems: "center", justifyContent: "center",
      gap: 6, marginTop: 10, paddingVertical: 8,
      borderRadius: 12, borderWidth: 1.5, borderColor: "#D4AF3760",
      borderStyle: "dashed",
    },
    addGoldBtnText: { fontSize: 12, fontWeight: "700", color: "#D4AF37" },

    // Gold modal
    goldPriceInfoBar: {
      flexDirection: "row", alignItems: "center", gap: 8,
      backgroundColor: "#D4AF3715", borderRadius: 14, padding: 12,
      marginBottom: 18, borderWidth: 1, borderColor: "#D4AF3730",
    },
    goldPriceInfoText: {
      flex: 1, fontSize: 12, fontWeight: "600", color: "#B8962E",
    },
    goldEstimate: {
      flexDirection: "row", alignItems: "center", gap: 6,
      backgroundColor: colors.incomeBg, borderRadius: 12,
      padding: 10, marginBottom: 16,
    },
    goldEstimateText: {
      fontSize: 13, fontWeight: "700", color: colors.incomeColor,
    },
    karatRow: { flexDirection: "row", gap: 8, marginBottom: 18 },
    karatChip: {
      flex: 1, alignItems: "center", paddingVertical: 10,
      borderRadius: 14, backgroundColor: colors.surface,
      borderWidth: 1.5, borderColor: colors.border,
    },
    karatChipActive: { backgroundColor: "#D4AF37", borderColor: "#D4AF37" },
    karatChipText: { fontSize: 14, fontWeight: "800", color: colors.gray600 },
    karatChipSub: { fontSize: 10, fontWeight: "600", color: colors.gray500, marginTop: 2 },

    // Manual price modal
    goldPriceEditBtn: {
      padding: 4,
    },
    manualPreview: {
      backgroundColor: colors.surface,
      borderRadius: 14, padding: 12, marginBottom: 16,
      gap: 6,
    },
    manualPreviewRow: {
      flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    },
    manualPreviewKarat: { fontSize: 13, fontWeight: "700", color: "#D4AF37" },
    manualPreviewPrice: { fontSize: 13, fontWeight: "600", color: colors.gray700 },
  });
