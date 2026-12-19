import { useState } from "react";
import {
  View, Text, StyleSheet, Modal, Pressable, Image, Dimensions,
  FlatList, Alert,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTranslation } from "react-i18next";
import { useTheme } from "../../store/theme-context";

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get("window");

export default function PhotoViewer({ photos, visible, onClose, onDelete }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const colors = theme.colors;
  const [currentIndex, setCurrentIndex] = useState(0);

  if (!photos || photos.length === 0) return null;

  function handleDelete() {
    const photo = photos[currentIndex];
    if (!photo) return;
    Alert.alert(t("photos.deleteTitle"), t("photos.deleteMsg"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"), style: "destructive",
        onPress: () => {
          onDelete(photo);
          if (photos.length <= 1) onClose();
          else if (currentIndex >= photos.length - 1) setCurrentIndex(Math.max(0, currentIndex - 1));
        }
      },
    ]);
  }

  return (
    <Modal visible={visible} animationType="fade" transparent statusBarTranslucent>
      <View style={s.overlay}>
        {/* Header */}
        <View style={s.header}>
          <Pressable onPress={onClose} style={s.headerBtn} hitSlop={12}>
            <Ionicons name="close" size={26} color="#FFF" />
          </Pressable>
          <Text style={s.counter}>
            {currentIndex + 1} / {photos.length}
          </Text>
          <Pressable onPress={handleDelete} style={s.headerBtn} hitSlop={12}>
            <Ionicons name="trash-outline" size={22} color="#FF6B6B" />
          </Pressable>
        </View>

        {/* Image */}
        <FlatList
          data={photos}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id?.toString() || item.photo_uri}
          initialScrollIndex={currentIndex}
          getItemLayout={(_, index) => ({ length: SCREEN_WIDTH, offset: SCREEN_WIDTH * index, index })}
          onMomentumScrollEnd={(e) => {
            const idx = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
            setCurrentIndex(idx);
          }}
          renderItem={({ item }) => (
            <View style={s.imageContainer}>
              <Image
                source={{ uri: item.photo_uri }}
                style={s.image}
                resizeMode="contain"
              />
            </View>
          )}
        />
      </View>
    </Modal>
  );
}

const s = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "#000",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingTop: 50,
    paddingBottom: 12,
  },
  headerBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.12)",
    justifyContent: "center",
    alignItems: "center",
  },
  counter: {
    color: "rgba(255,255,255,0.7)",
    fontSize: 14,
    fontWeight: "600",
  },
  imageContainer: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT - 120,
    justifyContent: "center",
    alignItems: "center",
  },
  image: {
    width: SCREEN_WIDTH - 16,
    height: SCREEN_HEIGHT - 180,
  },
});
