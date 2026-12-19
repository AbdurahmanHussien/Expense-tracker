import { useLayoutEffect } from "react";
import { Text, StyleSheet, ScrollView } from "react-native";
import { useTranslation } from "react-i18next";
import { useTheme } from "../store/theme-context";
import DatabaseBackup from "../components/UI/DatabaseBackup";
import ThemeToggle from "../components/UI/ThemeToggle";
import LanguageSelector from "../components/UI/LanguageSelector";
import SecurityToggle from "../components/UI/SecurityToggle";
import AiCoachSettings from "../components/UI/AiCoachSettings";

function Settings({ navigation }) {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const styles = getStyles(colors);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t("settings.title") });
  }, [navigation, t]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
    >
      <Text style={styles.sectionTitle}>{t("database.title")}</Text>
      <DatabaseBackup />

      <Text style={styles.sectionTitle}>{t("settings.appearance")}</Text>
      <ThemeToggle />
      <LanguageSelector />

      <Text style={styles.sectionTitle}>{t("settings.security")}</Text>
      <SecurityToggle />

      <Text style={[styles.sectionTitle, styles.aiCoachTitle]}>
        {t("aiCoach.title")}
      </Text>
      <AiCoachSettings />
    </ScrollView>
  );
}

export default Settings;

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.gray100,
    },
    content: {
      padding: 24,
      paddingBottom: 40,
    },
    sectionTitle: {
      fontSize: 13,
      fontWeight: "700",
      color: colors.gray500,
      textTransform: "uppercase",
      letterSpacing: 0.5,
      marginBottom: 8,
      marginLeft: 4,
      marginTop: 8,
    },
    aiCoachTitle: {
      marginTop: 12,
    },
  });
