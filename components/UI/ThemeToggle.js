import { View, Text, StyleSheet, Pressable } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";

const MODES = [
  { key: "light", icon: "sunny", labelKey: "theme.light" },
  { key: "system", icon: "phone-portrait-outline", labelKey: "theme.system" },
  { key: "dark", icon: "moon", labelKey: "theme.dark" },
];

export default function ThemeToggle() {
  const { theme, isDark, themeMode, setThemeMode } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const s = getStyles(colors);
  const activeMode = themeMode || (isDark ? "dark" : "light");

  return (
    <View style={s.container}>
      <View style={s.row}>
        <View style={s.rowIcon}>
          <Ionicons
            name={activeMode === "dark" ? "moon" : activeMode === "light" ? "sunny" : "phone-portrait-outline"}
            size={18}
            color={colors.primary400}
          />
        </View>
        <View style={s.texts}>
          <Text style={s.rowLabel}>{t("theme.title")}</Text>
          <Text style={s.rowSub}>{t("theme.subtitle")}</Text>
        </View>
      </View>

      <View style={s.segmented}>
        {MODES.map((mode) => {
          const active = activeMode === mode.key;
          return (
            <Pressable
              key={mode.key}
              style={[s.segment, active && s.segmentActive]}
              onPress={() => {
                if (typeof setThemeMode === "function") setThemeMode(mode.key);
              }}
            >
              <Ionicons
                name={mode.icon}
                size={15}
                color={active ? "#FFF" : colors.gray500}
              />
              <Text style={[s.segmentText, active && s.segmentTextActive]}>
                {t(mode.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 10,
      gap: 14,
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
    segmented: {
      flexDirection: "row",
      backgroundColor: colors.gray100,
      borderRadius: 12,
      padding: 3,
      gap: 3,
    },
    segment: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 5,
      paddingVertical: 9,
      borderRadius: 10,
    },
    segmentActive: {
      backgroundColor: colors.primary500,
      elevation: 2,
      shadowColor: colors.primary500,
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.25,
    },
    segmentText: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray500,
    },
    segmentTextActive: {
      color: "#FFF",
    },
  });
