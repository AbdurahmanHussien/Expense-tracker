import { useContext, useState } from "react";
import { View, Text, StyleSheet, Pressable, ScrollView, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { useTranslation } from "react-i18next";
import * as Haptics from "expo-haptics";
import { useTheme } from "../../store/theme-context";
import { AppContext } from "../../store/app-context";
import {
  incrementTemplateUseCount,
  deleteTemplate as deleteTemplateDB,
} from "../../utils/database";
import { categoryLabel } from "../../utils/categoryLabel";

export default function TemplateStrip() {
  const { templates, categories, accounts } = useContext(AppContext);
  const { theme } = useTheme();
  const colors = theme.colors;
  const navigation = useNavigation();
  const { t } = useTranslation();
  const s = getStyles(colors);
  const appCtx = useContext(AppContext);

  const [expanded, setExpanded] = useState(false);

  if (!templates || templates.length === 0) return null;

  async function handleUseTemplate(template) {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    try {
      await incrementTemplateUseCount(template.id);
      appCtx.updateTemplateLocal(template.id, { use_count: (template.use_count || 0) + 1 });
    } catch { }

    navigation.navigate("ManageTransaction", {
      templateData: {
        type: template.type,
        description: template.description || "",
        amount: template.amount || "",
        account_id: template.account_id,
        transfer_to_account_id: template.transfer_to_account_id,
        category_id: template.category_id,
      },
    });
  }

  function handleDeleteTemplate(template) {
    Alert.alert(t("templates.delete"), t("templates.deleteMsg", { name: template.name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"), style: "destructive",
        onPress: async () => {
          await deleteTemplateDB(template.id);
          appCtx.deleteTemplateLocal(template.id);
        }
      },
    ]);
  }

  const TYPE_ICONS = {
    expense: { icon: "arrow-up-circle", color: colors.expenseColor },
    income: { icon: "arrow-down-circle", color: colors.incomeColor },
    transfer: { icon: "swap-horizontal", color: colors.transfer500 },
  };

  const displayTemplates = expanded ? templates : templates.slice(0, 6);

  return (
    <View style={s.container}>
      <Pressable style={s.header} onPress={() => setExpanded(!expanded)}>
        <Ionicons name="flash" size={16} color={colors.accent500} />
        <Text style={s.headerText}>{t("templates.quickAdd")}</Text>
        <View style={s.countBadge}>
          <Text style={s.countText}>{templates.length}</Text>
        </View>
        <Ionicons
          name={expanded ? "chevron-up" : "chevron-down"}
          size={16}
          color={colors.gray500}
        />
      </Pressable>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={s.scrollContent}
      >
        {displayTemplates.map((tmpl) => {
          const typeConfig = TYPE_ICONS[tmpl.type] || TYPE_ICONS.expense;
          const cat = tmpl.category_id
            ? categories.find((c) => c.id === tmpl.category_id)
            : null;

          return (
            <Pressable
              key={tmpl.id}
              style={({ pressed }) => [s.card, pressed && s.cardPressed]}
              onPress={() => handleUseTemplate(tmpl)}
              onLongPress={() => handleDeleteTemplate(tmpl)}
            >
              <View style={[s.cardIcon, { backgroundColor: (tmpl.color || colors.primary500) + "20" }]}>
                <Ionicons name={tmpl.icon || "flash"} size={18} color={tmpl.color || colors.primary500} />
              </View>
              <Text style={s.cardName} numberOfLines={1}>{tmpl.name}</Text>
              {tmpl.amount > 0 && (
                <Text style={[s.cardAmount, { color: typeConfig.color }]}>
                  {tmpl.amount.toFixed(0)}
                </Text>
              )}
              {cat && (
                <View style={[s.catBadge, { backgroundColor: cat.color + "18" }]}>
                  <Ionicons name={cat.icon} size={9} color={cat.color} />
                  <Text style={[s.catText, { color: cat.color }]} numberOfLines={1}>{categoryLabel(cat, t)}</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      marginBottom: 4,
    },
    header: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      paddingHorizontal: 20,
      paddingVertical: 8,
    },
    headerText: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.gray700,
      flex: 1,
    },
    countBadge: {
      backgroundColor: colors.accent500 + "20",
      paddingHorizontal: 7,
      paddingVertical: 2,
      borderRadius: 8,
    },
    countText: {
      fontSize: 11,
      fontWeight: "700",
      color: colors.accent500,
    },
    scrollContent: {
      paddingHorizontal: 16,
      gap: 10,
      paddingBottom: 4,
    },
    card: {
      width: 110,
      backgroundColor: colors.surface,
      borderRadius: 16,
      padding: 12,
      borderWidth: 1,
      borderColor: colors.border,
      alignItems: "center",
      gap: 6,
      elevation: 1,
      shadowColor: "#000",
      shadowRadius: 4,
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.04,
    },
    cardPressed: {
      opacity: 0.7,
      transform: [{ scale: 0.96 }],
    },
    cardIcon: {
      width: 36,
      height: 36,
      borderRadius: 12,
      justifyContent: "center",
      alignItems: "center",
    },
    cardName: {
      fontSize: 12,
      fontWeight: "700",
      color: colors.gray800,
      textAlign: "center",
    },
    cardAmount: {
      fontSize: 14,
      fontWeight: "800",
    },
    catBadge: {
      flexDirection: "row",
      alignItems: "center",
      gap: 3,
      paddingHorizontal: 6,
      paddingVertical: 2,
      borderRadius: 6,
    },
    catText: {
      fontSize: 9,
      fontWeight: "700",
      maxWidth: 60,
    },
  });
