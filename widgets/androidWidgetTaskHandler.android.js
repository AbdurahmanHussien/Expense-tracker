import { registerWidgetTaskHandler } from "react-native-android-widget";
import { buildSpendWiseWidget } from "../utils/androidWidget";

registerWidgetTaskHandler(async ({ widgetAction, renderWidget }) => {
  if (widgetAction === "WIDGET_DELETED") return;
  const tree = await buildSpendWiseWidget();
  if (tree) renderWidget(tree);
});
