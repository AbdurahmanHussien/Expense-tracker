import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";

export default function UsdMonthCard({ summary }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = getStyles(colors);

  if (!summary) return null;

  const usdIncome = `$${Number(summary.usdIncome || 0).toFixed(2)}`;
  const usdConverted = `$${Number(summary.usdConverted || 0).toFixed(2)}`;
  const usdSpent =
    summary.usdSpent == null ? null : `$${Number(summary.usdSpent).toFixed(2)}`;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="logo-usd" size={16} color={colors.primary400} />
        <Text style={styles.title}>{t("usdFeel.monthTitle")}</Text>
      </View>
      <Text style={styles.row}>{t("usdFeel.usdIncome", { amount: usdIncome })}</Text>
      <Text style={styles.row}>{t("usdFeel.usdConverted", { amount: usdConverted })}</Text>
      <Text style={styles.row}>
        {t("usdFeel.egpSpent", { amount: Number(summary.egpSpent || 0).toFixed(2) })}
      </Text>
      {usdSpent ? (
        <Text style={styles.rowStrong}>{t("usdFeel.usdSpent", { amount: usdSpent })}</Text>
      ) : null}
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    card: {
      backgroundColor: colors.surface,
      borderRadius: 20,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
      elevation: 2,
      shadowColor: "#000",
      shadowRadius: 6,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.05,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 7,
      marginBottom: 14,
    },
    title: {
      fontSize: 14,
      fontWeight: "800",
      color: colors.gray800,
      letterSpacing: -0.2,
    },
    row: {
      fontSize: 13,
      color: colors.gray700,
      fontWeight: "600",
      marginBottom: 8,
    },
    rowStrong: {
      fontSize: 13,
      color: colors.gray800,
      fontWeight: "800",
      marginBottom: 2,
    },
  });
