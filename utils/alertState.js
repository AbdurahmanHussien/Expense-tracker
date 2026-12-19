import AsyncStorage from "@react-native-async-storage/async-storage";

const ALERT_STATE_KEY = "spendwise.alertState";

export async function loadAlertState() {
  try {
    const raw = await AsyncStorage.getItem(ALERT_STATE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {};
    }
    return parsed;
  } catch {
    return {};
  }
}

export async function saveAlertState(state) {
  try {
    await AsyncStorage.setItem(ALERT_STATE_KEY, JSON.stringify(state ?? {}));
  } catch {
    // Persistence is best-effort; a failed write must not block alerts.
  }
}
