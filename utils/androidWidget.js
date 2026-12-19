import React from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "@spendwise_widget_v1";
export const ANDROID_WIDGET_NAME = "SpendWise";

export async function buildSpendWiseWidget() {
  if (Platform.OS !== "android") return null;
  const React = require("react");
  const { FlexWidget, TextWidget } = require("react-native-android-widget");

  let balance = "—";
  let sub = "";
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw);
      balance = p.balanceText ?? "—";
      sub = p.subtitle ?? "";
    }
  } catch {
    /* ignore */
  }
  return (
    <FlexWidget
      style={{
        flexDirection: "column",
        justifyContent: "center",
        padding: 14,
        backgroundColor: "#312e81",
      }}
    >
      <TextWidget
        text="Spend Wise"
        style={{ fontSize: 11, color: "#a5b4fc", marginBottom: 4 }}
      />
      <TextWidget
        text={balance}
        style={{ fontSize: 17, color: "#ffffff", fontWeight: "700" }}
      />
      {sub ? (
        <TextWidget
          text={sub}
          style={{ fontSize: 10, color: "#c7d2fe", marginTop: 4 }}
        />
      ) : null}
    </FlexWidget>
  );
}

export async function syncAndroidHomeWidget(balanceText, subtitle) {
  if (Platform.OS !== "android") return;
  let requestWidgetUpdate;
  try {
    requestWidgetUpdate = require("react-native-android-widget").requestWidgetUpdate;
  } catch {
    return;
  }
  try {
    await AsyncStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        balanceText: balanceText ?? "—",
        subtitle: subtitle ?? "",
      })
    );
    await requestWidgetUpdate({
      widgetName: ANDROID_WIDGET_NAME,
      renderWidget: async () => buildSpendWiseWidget(),
      widgetNotFound: () => {},
    });
  } catch (e) {
    console.warn("Android widget update skipped:", e?.message || e);
  }
}
