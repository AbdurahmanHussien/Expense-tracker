import { useState, useContext } from "react";
import { View, Text, TextInput, StyleSheet, Pressable, Alert } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";
import { AppContext } from "../../store/app-context";
import { insertTag as insertTagDB, deleteTag as deleteTagDB } from "../../utils/database";

const TAG_COLORS = [
  "#6366F1", "#8B5CF6", "#EC4899", "#F43F5E", "#F97316",
  "#EAB308", "#22C55E", "#14B8A6", "#06B6D4", "#3B82F6",
  "#A855F7", "#78716C",
];

export default function TagPicker({ selectedTagIds = [], onTagsChange }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const colors = theme.colors;
  const appCtx = useContext(AppContext);
  const s = getStyles(colors);

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState("");
  const [newColor, setNewColor] = useState(TAG_COLORS[0]);

  function toggleTag(tagId) {
    const next = selectedTagIds.includes(tagId)
      ? selectedTagIds.filter((id) => id !== tagId)
      : [...selectedTagIds, tagId];
    onTagsChange(next);
  }

  async function handleCreateTag() {
    const name = newName.trim();
    if (!name) return;
    try {
      const id = await insertTagDB(name, newColor);
      appCtx.addTag({ id, name, color: newColor });
      onTagsChange([...selectedTagIds, id]);
      setNewName("");
      setShowCreate(false);
    } catch (e) {
      if (e.message?.includes("UNIQUE")) {
        Alert.alert(t("common.error"), t("tags.duplicate"));
      }
    }
  }

  async function handleDeleteTag(tag) {
    Alert.alert(t("tags.delete"), t("tags.deleteMsg", { name: tag.name }), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"), style: "destructive", onPress: async () => {
          await deleteTagDB(tag.id);
          appCtx.deleteTagLocal(tag.id);
          onTagsChange(selectedTagIds.filter((id) => id !== tag.id));
        }
      },
    ]);
  }

  return (
    <View style={s.container}>
      <View style={s.chipGrid}>
        {appCtx.tags.map((tag) => {
          const isSelected = selectedTagIds.includes(tag.id);
          return (
            <Pressable
              key={tag.id}
              onPress={() => toggleTag(tag.id)}
              onLongPress={() => handleDeleteTag(tag)}
              style={[
                s.chip,
                isSelected && { backgroundColor: tag.color + "33", borderColor: tag.color },
              ]}
            >
              {isSelected && (
                <Ionicons name="checkmark-circle" size={14} color={tag.color} />
              )}
              <View style={[s.tagDot, { backgroundColor: tag.color }]} />
              <Text
                style={[s.chipText, isSelected && { color: tag.color, fontWeight: "700" }]}
                numberOfLines={1}
              >
                {tag.name}
              </Text>
            </Pressable>
          );
        })}

        {/* Add tag button */}
        <Pressable
          onPress={() => setShowCreate(!showCreate)}
          style={[s.chip, s.addChip]}
        >
          <Ionicons name={showCreate ? "close" : "add"} size={16} color={colors.primary400} />
          <Text style={[s.chipText, { color: colors.primary400 }]}>
            {showCreate ? t("common.cancel") : t("tags.addTag")}
          </Text>
        </Pressable>
      </View>

      {/* Inline create form */}
      {showCreate && (
        <View style={s.createForm}>
          <TextInput
            style={s.nameInput}
            value={newName}
            onChangeText={setNewName}
            placeholder={t("tags.namePlaceholder")}
            placeholderTextColor={colors.gray500}
            autoFocus
            maxLength={20}
          />
          <View style={s.colorRow}>
            {TAG_COLORS.map((c) => (
              <Pressable
                key={c}
                onPress={() => setNewColor(c)}
                style={[
                  s.colorDot,
                  { backgroundColor: c },
                  newColor === c && s.colorDotSelected,
                ]}
              />
            ))}
          </View>
          <Pressable
            onPress={handleCreateTag}
            style={[s.createBtn, !newName.trim() && { opacity: 0.4 }]}
            disabled={!newName.trim()}
          >
            <Ionicons name="checkmark" size={18} color="#FFF" />
            <Text style={s.createBtnText}>{t("tags.create")}</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    container: {
      gap: 10,
    },
    chipGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
      paddingTop: 4,
    },
    chip: {
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      paddingHorizontal: 11,
      paddingVertical: 7,
      borderRadius: 20,
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    addChip: {
      borderStyle: "dashed",
      borderColor: colors.primary400,
      backgroundColor: colors.primary50,
    },
    tagDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    chipText: {
      fontSize: 12,
      fontWeight: "600",
      color: colors.gray500,
      maxWidth: 100,
    },
    createForm: {
      backgroundColor: colors.primary50,
      borderRadius: 16,
      padding: 14,
      gap: 10,
    },
    nameInput: {
      fontSize: 14,
      color: colors.gray800,
      backgroundColor: colors.surface,
      borderRadius: 12,
      paddingHorizontal: 14,
      paddingVertical: 10,
      borderWidth: 1,
      borderColor: colors.border,
    },
    colorRow: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 8,
    },
    colorDot: {
      width: 28,
      height: 28,
      borderRadius: 14,
    },
    colorDotSelected: {
      borderWidth: 3,
      borderColor: colors.gray800,
      transform: [{ scale: 1.15 }],
    },
    createBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      backgroundColor: colors.primary500,
      borderRadius: 12,
      paddingVertical: 10,
    },
    createBtnText: {
      fontSize: 14,
      fontWeight: "700",
      color: "#FFF",
    },
  });
