import { View, Text, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";

export default function TopThingsCard({ items, currencySymbol, shownAmount }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = getStyles(colors);

  if (!items || items.length === 0) return null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Ionicons name="pricetag" size={16} color={colors.primary400} />
        <Text style={styles.title}>{t("topThings.title")}</Text>
      </View>
      {items.map((item, index) => (
        <View key={`${item.name}-${index}`} style={styles.row}>
          <Text style={styles.rank}>{index + 1}</Text>
          <Text style={styles.name} numberOfLines={1}>
            {item.name}
          </Text>
          <Text style={styles.amount}>
            {Number(shownAmount(item.amount)).toFixed(0)} {currencySymbol}
          </Text>
        </View>
      ))}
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
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      marginBottom: 10,
    },
    rank: {
      width: 18,
      fontSize: 13,
      fontWeight: "800",
      color: colors.primary400,
    },
    name: {
      flex: 1,
      fontSize: 13,
      color: colors.gray700,
      fontWeight: "600",
    },
    amount: {
      fontSize: 13,
      fontWeight: "800",
      color: colors.expenseColor,
    },
  });
