import { useEffect, useState } from "react";
import { View, Text, Switch, TextInput, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";
import {
  getAiCoachSettings,
  saveGeminiApiKey,
  setAiRoastEnabled,
} from "../../utils/roast";

export default function AiCoachSettings() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const colors = theme.colors;
  const s = getStyles(colors);

  const [apiKey, setApiKey] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [hasKey, setHasKey] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const settings = await getAiCoachSettings();
      if (cancelled) return;
      setApiKey(settings.apiKey);
      setEnabled(settings.enabled);
      setHasKey(Boolean(settings.apiKey));
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function persistKey() {
    try {
      await saveGeminiApiKey(apiKey);
      const settings = await getAiCoachSettings();
      setApiKey(settings.apiKey);
      setEnabled(settings.enabled);
      setHasKey(Boolean(settings.apiKey));
    } catch {
      // Keep the typed value; a later blur can retry the save.
    }
  }

  async function handleToggle(value) {
    if (!hasKey) return;
    setEnabled(value);
    try {
      await setAiRoastEnabled(value);
    } catch {
      setEnabled(!value);
    }
  }

  return (
    <View style={s.card}>
      <View style={s.row}>
        <View style={s.rowIcon}>
          <Ionicons name="sparkles-outline" size={18} color={colors.primary400} />
        </View>
        <View style={s.texts}>
          <Text style={s.rowLabel}>{t("aiCoach.roastToggle")}</Text>
          <Text style={s.rowSub}>{t("aiCoach.roastToggleDesc")}</Text>
        </View>
        <Switch
          value={enabled}
          onValueChange={handleToggle}
          disabled={!hasKey}
          trackColor={{ false: colors.gray300, true: colors.primary400 }}
          thumbColor={"white"}
        />
      </View>

      <Text style={s.fieldLabel}>{t("aiCoach.apiKey")}</Text>
      <TextInput
        style={s.input}
        value={apiKey}
        onChangeText={setApiKey}
        onBlur={persistKey}
        onSubmitEditing={persistKey}
        placeholder={t("aiCoach.apiKeyPlaceholder")}
        placeholderTextColor={colors.gray500}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete="off"
        textContentType="password"
      />

      <Text style={s.privacy}>{t("aiCoach.privacyNote")}</Text>
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 10,
      gap: 10,
    },
    row: {
      flexDirection: "row",
      alignItems: "center",
      gap: 12,
    },
    rowIcon: {
      width: 36,
      height: 36,
      borderRadius: 10,
      backgroundColor: colors.primary100,
      justifyContent: "center",
      alignItems: "center",
    },
    texts: {
      flex: 1,
      justifyContent: "center",
    },
    rowLabel: {
      fontSize: 15,
      fontWeight: "600",
      color: colors.gray800,
    },
    rowSub: {
      fontSize: 12,
      fontWeight: "500",
      color: colors.gray500,
      marginTop: 2,
    },
    fieldLabel: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.gray500,
      marginTop: 4,
    },
    input: {
      backgroundColor: colors.gray100,
      borderRadius: 14,
      paddingHorizontal: 14,
      paddingVertical: 12,
      fontSize: 15,
      color: colors.gray800,
      borderWidth: 1,
      borderColor: colors.border,
    },
    privacy: {
      fontSize: 12,
      fontWeight: "500",
      color: colors.gray500,
      lineHeight: 18,
    },
  });
