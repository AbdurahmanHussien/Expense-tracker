import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";

export default function SafeToSpendCard({ daily, spentToday }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = getStyles(colors);
  const overToday = spentToday > daily;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <View style={styles.iconWrap}>
          <Ionicons name="wallet-outline" size={18} color={colors.primary400} />
        </View>
        <Text style={styles.title}>{t("safeToSpend.title")}</Text>
      </View>
      <Text style={[styles.daily, { color: overToday ? colors.expenseColor : colors.incomeColor }]}>
        {t("safeToSpend.amount", { amount: Number(daily).toFixed(2) })}
      </Text>
      <Text style={styles.spent}>
        {t("safeToSpend.spentToday", { amount: Number(spentToday).toFixed(2) })}
      </Text>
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
      gap: 10,
      marginBottom: 10,
    },
    iconWrap: {
      width: 32,
      height: 32,
      borderRadius: 10,
      backgroundColor: colors.primary100,
      justifyContent: "center",
      alignItems: "center",
    },
    title: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray500,
      textTransform: "uppercase",
      letterSpacing: 0.6,
    },
    daily: {
      fontSize: 28,
      fontWeight: "800",
      letterSpacing: -0.4,
      marginBottom: 4,
    },
    spent: {
      fontSize: 13,
      fontWeight: "600",
      color: colors.gray500,
    },
  });
