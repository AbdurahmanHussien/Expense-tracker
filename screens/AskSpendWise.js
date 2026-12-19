import { useCallback, useContext, useLayoutEffect, useRef, useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  Pressable,
  KeyboardAvoidingView,
  Platform,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import * as Haptics from "expo-haptics";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import { generateGeminiText } from "../utils/gemini";
import { getAiCoachSettings } from "../utils/roast";
import {
  buildChatPrompt,
  buildMonthSnapshot,
  canSendChat,
  getChatCount,
  incrementChatCount,
} from "../utils/aiChat";
import { getLocalDateString } from "../utils/date";
import { rankSpendThings, TOP_THINGS_LIMIT } from "../utils/spendThings";
import { resolveThingGroups } from "../utils/spendThingsStore";

const SUGGESTED_KEYS = [
  "askSpendWise.promptWhere",
  "askSpendWise.promptThing",
  "askSpendWise.promptLeft",
  "askSpendWise.promptRoast",
];

function AskSpendWise({ navigation }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t, i18n } = useTranslation();
  const styles = getStyles(colors);
  const { transactions, accounts, categories, budgets, exchangeRate, walletLinkedTxIds } =
    useContext(AppContext);

  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [hasKey, setHasKey] = useState(true);
  const [atLimit, setAtLimit] = useState(false);
  const [errorText, setErrorText] = useState("");
  const listRef = useRef(null);
  const sendingRef = useRef(false);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t("askSpendWise.title") });
  }, [navigation, t]);

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      async function loadGate() {
        const settings = await getAiCoachSettings();
        const count = await getChatCount(getLocalDateString());
        if (cancelled) return;
        setHasKey(Boolean(settings.apiKey));
        setAtLimit(!canSendChat(count));
      }
      loadGate();
      return () => {
        cancelled = true;
      };
    }, [])
  );

  function openSettings() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    navigation.navigate("Settings");
  }

  async function sendQuestion(rawText) {
    const question = String(rawText || "").trim();
    if (!question || sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setErrorText("");

    try {
      const settings = await getAiCoachSettings();
      if (!settings.apiKey) {
        setHasKey(false);
        openSettings();
        return;
      }
      setHasKey(true);

      const today = getLocalDateString();
      const count = await getChatCount(today);
      if (!canSendChat(count)) {
        setAtLimit(true);
        return;
      }

      const userMessage = { id: `u-${Date.now()}`, role: "user", text: question };
      setMessages((prev) => [...prev, userMessage]);
      setDraft("");

      const now = new Date();
      const month = getLocalDateString(now).slice(0, 7);
      const monthExpenses = (transactions || []).filter((tx) => {
        if (tx.type !== "expense") return false;
        if (walletLinkedTxIds?.has?.(tx.id)) return false;
        const date = tx.date instanceof Date ? tx.date : new Date(tx.date);
        return getLocalDateString(date).slice(0, 7) === month;
      });
      const resolved = await resolveThingGroups({
        transactions: monthExpenses,
        apiKey: settings.apiKey,
        generateGeminiText,
      });
      const topThings = rankSpendThings({
        transactions: monthExpenses,
        groups: resolved.groups,
        accounts,
        exchangeRate,
        limit: TOP_THINGS_LIMIT,
      });
      const snapshot = buildMonthSnapshot({
        transactions,
        categories,
        budgets,
        accounts,
        exchangeRate,
        now,
        t,
        topThings,
      });
      const prompt = buildChatPrompt({
        language: i18n.language,
        question,
        snapshot,
      });
      const result = await generateGeminiText({
        apiKey: settings.apiKey,
        prompt,
      });

      if (!result?.ok || !result.text) {
        setErrorText(t("askSpendWise.sendFailed"));
        return;
      }

      try {
        await incrementChatCount(today);
        setAtLimit(!canSendChat(count + 1));
      } catch {
        // Keep the successful answer even if the daily counter cannot be saved.
      }
      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: "assistant", text: result.text.trim() },
      ]);
    } catch {
      setErrorText(t("askSpendWise.sendFailed"));
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={88}
    >
      {!hasKey ? (
        <Pressable style={styles.banner} onPress={openSettings}>
          <Ionicons name="key-outline" size={18} color={colors.primary400} />
          <Text style={styles.bannerText}>{t("askSpendWise.noKey")}</Text>
          <Text style={styles.bannerAction}>{t("askSpendWise.openSettings")}</Text>
        </Pressable>
      ) : null}

      {atLimit ? (
        <View style={styles.banner}>
          <Ionicons name="hourglass-outline" size={18} color={colors.expenseColor} />
          <Text style={styles.bannerText}>{t("askSpendWise.dailyLimit")}</Text>
        </View>
      ) : null}

      <FlatList
        ref={listRef}
        data={messages}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: true })}
        ListEmptyComponent={
          <Text style={styles.emptyHint}>{t("askSpendWise.emptyHint")}</Text>
        }
        renderItem={({ item }) => (
          <View
            style={[
              styles.bubble,
              item.role === "user" ? styles.userBubble : styles.assistantBubble,
            ]}
          >
            <Text
              style={[
                styles.bubbleText,
                item.role === "user" ? styles.userText : styles.assistantText,
              ]}
            >
              {item.text}
            </Text>
          </View>
        )}
      />

      <View style={styles.suggestRow}>
        {SUGGESTED_KEYS.map((key) => (
          <Pressable
            key={key}
            style={styles.chip}
            onPress={() => sendQuestion(t(key))}
            disabled={sending || atLimit}
          >
            <Text style={styles.chipText}>{t(key)}</Text>
          </Pressable>
        ))}
      </View>

      {errorText ? <Text style={styles.errorText}>{errorText}</Text> : null}

      <View style={styles.composer}>
        <TextInput
          style={styles.input}
          value={draft}
          onChangeText={setDraft}
          placeholder={t("askSpendWise.placeholder")}
          placeholderTextColor={colors.gray500}
          editable={!sending && !atLimit}
          multiline
        />
        <Pressable
          style={[styles.sendBtn, (sending || atLimit) && styles.sendBtnDisabled]}
          onPress={() => sendQuestion(draft)}
          disabled={sending || atLimit}
        >
          <Ionicons name="send" size={18} color="#FFFFFF" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

export default AskSpendWise;

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    banner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginHorizontal: 16,
      marginTop: 12,
      padding: 12,
      borderRadius: 14,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bannerText: {
      flex: 1,
      fontSize: 13,
      fontWeight: "600",
      color: colors.gray700,
    },
    bannerAction: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.primary400,
    },
    list: {
      padding: 16,
      paddingBottom: 8,
      flexGrow: 1,
    },
    emptyHint: {
      marginTop: 24,
      textAlign: "center",
      color: colors.gray500,
      fontSize: 14,
      fontWeight: "600",
    },
    bubble: {
      maxWidth: "86%",
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 10,
      marginBottom: 10,
    },
    userBubble: {
      alignSelf: "flex-end",
      backgroundColor: colors.primary500,
    },
    assistantBubble: {
      alignSelf: "flex-start",
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
    },
    bubbleText: {
      fontSize: 15,
      lineHeight: 21,
    },
    userText: {
      color: "#FFFFFF",
      fontWeight: "600",
    },
    assistantText: {
      color: colors.gray800,
    },
    suggestRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 8,
    },
    chip: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderWidth: 1,
      borderColor: colors.border,
    },
    chipText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray700,
    },
    errorText: {
      paddingHorizontal: 16,
      paddingBottom: 6,
      color: colors.expenseColor,
      fontSize: 13,
      fontWeight: "600",
    },
    composer: {
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 8,
      paddingHorizontal: 16,
      paddingBottom: 16,
      paddingTop: 4,
    },
    input: {
      flex: 1,
      minHeight: 44,
      maxHeight: 120,
      borderRadius: 16,
      paddingHorizontal: 14,
      paddingVertical: 10,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.border,
      color: colors.gray800,
      fontSize: 15,
    },
    sendBtn: {
      width: 44,
      height: 44,
      borderRadius: 14,
      backgroundColor: colors.primary500,
      alignItems: "center",
      justifyContent: "center",
    },
    sendBtnDisabled: {
      opacity: 0.5,
    },
  });
