import { useState, useEffect, useContext } from "react";
import { View, useColorScheme } from "react-native";
import { StatusBar } from "expo-status-bar";
import { NavigationContainer } from "@react-navigation/native";
import { createStackNavigator, CardStyleInterpolators, TransitionPresets } from "@react-navigation/stack";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { I18nManager } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { I18nextProvider, useTranslation } from "react-i18next";
import i18n from "./utils/i18n";
import { setupReminderNotification, notifySpendAlert } from "./utils/notifications";
import { getLocalDateString, parseLocalDate } from "./utils/date";
import { runNewExpenseAlert } from "./utils/expenseAlerts";
import { fetchUsdToEgpRate } from "./utils/currency";
import { billsToNotify } from "./utils/bills";
import {
  compareMidMonth,
  shouldSendMidMonthAlert,
  midMonthAlertMonthKey,
  MID_MONTH_ALERT_KEY,
} from "./utils/usdFeel";

import ManageTransaction from "./screens/ManageTransaction";
import ManageAccount from "./screens/ManageAccount";
import ManageCategories from "./screens/ManageCategories";
import RecentExpenses from "./screens/RecentExpenses";
import AllExpenses from "./screens/AllExpenses";
import Accounts from "./screens/Accounts";
import Analytics from "./screens/Analytics";
import MonthlyReport from "./screens/MonthlyReport";
import SavingsGoals from "./screens/SavingsGoals";
import RecurringTransactions, { advanceDate } from "./screens/RecurringTransactions";
import BillReminders from "./screens/BillReminders";
import DebtTracker from "./screens/DebtTracker";
import Subscriptions from "./screens/Subscriptions";
import NetWorthHistory from "./screens/NetWorthHistory";
import SavingsWallets from "./screens/SavingsWallets";
import TopExpenses from "./screens/TopExpenses";
import SplitBills from "./screens/SplitBills";
import BudgetDashboard from "./screens/BudgetDashboard";
import AccountDetail from "./screens/AccountDetail";
import Settings from "./screens/Settings";
import AskSpendWise from "./screens/AskSpendWise";

import IconButton from "./components/UI/IconButton";
import AndroidWidgetSync from "./components/AndroidWidgetSync";
import LoadingOverlay from "./components/UI/LoadingOverlay";
import SecurityWrapper from "./components/UI/SecurityWrapper";
import AppContextProvider, { AppContext } from "./store/app-context";
import { ThemeProvider, useTheme } from "./store/theme-context";
import { LanguageProvider, LANG_STORAGE_KEY } from "./store/language-context";
import {
  initDB,
  fetchAccounts as fetchAccountsDB,
  fetchTransactions as fetchTransactionsDB,
  fetchCategories as fetchCategoriesDB,
  fetchBudgets as fetchBudgetsDB,
  fetchGoals as fetchGoalsDB,
  fetchRecurring as fetchRecurringDB,
  fetchBills as fetchBillsDB,
  fetchTags as fetchTagsDB,
  fetchTemplates as fetchTemplatesDB,
  fetchDebts as fetchDebtsDB,
  fetchSavingsWallets as fetchSavingsWalletsDB,
  fetchWalletTransfers as fetchWalletTransfersDB,
  fetchGoldAssets as fetchGoldAssetsDB,
  insertTransaction,
  updateRecurringNextDue,
  insertAccount,
  insertCategory,
  DEFAULT_CATEGORIES,
} from "./utils/database";

const Stack = createStackNavigator();
const BottomTab = createBottomTabNavigator();

function ExpensesOverview() {
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();

  return (
    <BottomTab.Navigator
      screenOptions={({ navigation }) => ({
        headerStyle: {
          backgroundColor: colors.primary800,
          elevation: 0,
          shadowOpacity: 0,
        },
        headerTintColor: colors.primary200,
        headerTitleStyle: {
          fontWeight: "700",
          fontSize: 20,
        },
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopWidth: 0,
          elevation: 12,
          shadowColor: "#000",
          shadowRadius: 16,
          shadowOffset: { width: 0, height: -4 },
          shadowOpacity: 0.08,
          height: 64,
          paddingTop: 4,
          paddingBottom: 8,
          marginHorizontal: 12,
          marginBottom: 10,
          borderRadius: 20,
          position: "absolute",
        },
        tabBarActiveTintColor: colors.primary400,
        tabBarInactiveTintColor: colors.gray500,
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: "700",
          letterSpacing: 0.2,
        },
        headerRight: () => (
          <IconButton
            icon="add"
            size={24}
            color={colors.primary200}
            onPress={() => navigation.navigate("ManageTransaction")}
          />
        ),
      })}
    >
      <BottomTab.Screen
        name="RecentExpenses"
        component={RecentExpenses}
        options={{
          title: t("nav.recent"),
          tabBarLabel: t("nav.recent"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="hourglass" color={color} size={size} />
          ),
        }}
      />
      <BottomTab.Screen
        name="AllExpenses"
        component={AllExpenses}
        options={{
          title: t("nav.all"),
          tabBarLabel: t("nav.all"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="list" color={color} size={size} />
          ),
        }}
      />
      <BottomTab.Screen
        name="Analytics"
        component={Analytics}
        options={{
          title: t("nav.analytics"),
          tabBarLabel: t("nav.analytics"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="bar-chart" color={color} size={size} />
          ),
          headerRight: null,
        }}
      />
      <BottomTab.Screen
        name="Accounts"
        component={Accounts}
        options={({ navigation }) => ({
          title: t("nav.accounts"),
          tabBarLabel: t("nav.accounts"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="wallet-outline" color={color} size={size} />
          ),
          headerRight: () => (
            <View style={{ flexDirection: "row" }}>
              <IconButton
                icon="settings-outline"
                size={24}
                color={colors.primary200}
                onPress={() => navigation.navigate("Settings")}
              />
              <IconButton
                icon="swap-horizontal"
                size={24}
                color={colors.primary200}
                onPress={() =>
                  navigation.navigate("ManageTransaction", {
                    initialType: "transfer",
                  })
                }
              />
              <IconButton
                icon="add"
                size={24}
                color={colors.primary200}
                onPress={() => navigation.navigate("ManageAccount")}
              />
            </View>
          ),
        })}
      />
      <BottomTab.Screen
        name="TopExpenses"
        component={TopExpenses}
        options={{
          title: t("topExpenses.tabLabel"),
          tabBarLabel: t("topExpenses.tabLabel"),
          tabBarIcon: ({ color, size }) => (
            <Ionicons name="trophy" color={color} size={size} />
          ),
          headerRight: null,
        }}
      />
    </BottomTab.Navigator>
  );
}

function Root({ initialLanguage }) {
  const [isLoading, setIsLoading] = useState(true);
  const appCtx = useContext(AppContext);
  const { theme } = useTheme();
  const colors = theme.colors;

  useEffect(() => {
    async function init() {
      await initDB();

      let accounts = await fetchAccountsDB();
      if (accounts.length === 0) {
        const id = await insertAccount("Cash", 0, "EGP");
        accounts = [{ id, name: "Cash", initial_balance: 0, currency: "EGP" }];
      }

      let categories = await fetchCategoriesDB();
      if (categories.length === 0) {
        for (const cat of DEFAULT_CATEGORIES) {
          const id = await insertCategory(cat.name, cat.icon, cat.color, true);
          categories.push({ id, ...cat, is_default: 1 });
        }
      }

      const transactions = await fetchTransactionsDB();
      const budgets = await fetchBudgetsDB();
      const goals = await fetchGoalsDB();
      const recurring = await fetchRecurringDB();
      const bills = await fetchBillsDB();
      const tags = await fetchTagsDB();
      const templates = await fetchTemplatesDB();
      const debts = await fetchDebtsDB();
      const savingsWallets = await fetchSavingsWalletsDB();
      const walletTransfers = await fetchWalletTransfersDB();
      const goldAssets = await fetchGoldAssetsDB();

      appCtx.setAccounts(accounts);
      appCtx.setCategories(categories);
      appCtx.setTransactions(transactions);
      appCtx.setBudgets(budgets);
      appCtx.setGoals(goals);
      appCtx.setRecurring(recurring);
      appCtx.setBills(bills);

      try {
        await notifyDueBills(bills);
      } catch (billError) {
        console.warn("Bill due notification failed", billError);
      }

      appCtx.setTags(tags);
      appCtx.setTemplates(templates);
      appCtx.setDebts(debts);
      appCtx.setSavingsWallets(savingsWallets);
      appCtx.setWalletTransfers(walletTransfers);
      appCtx.setGoldAssets(goldAssets);

      const hasMultiCurrency = accounts.some(
        (a) => (a.currency || "EGP") !== "EGP"
      );
      let exchangeRate = appCtx.exchangeRate;
      if (hasMultiCurrency) {
        try {
          exchangeRate = await fetchUsdToEgpRate();
        } catch {
          exchangeRate = exchangeRate || null;
        }
      }

      // Auto-log overdue recurring transactions
      const today = getLocalDateString();
      let autoLogged = 0;
      let knownTransactions = transactions.slice();
      for (const r of recurring) {
        if (!r.is_active || r.next_due > today) continue;
        try {
          const txData = {
            type: r.type, description: r.description, amount: r.amount,
            account_id: r.account_id,
            transfer_to_account_id: r.transfer_to_account_id || null,
            category_id: r.category_id || null,
            received_amount: null,
            notes: null,
            date: today,
          };
          const newId = await insertTransaction(txData);
          const savedTx = { ...txData, id: newId, date: parseLocalDate(today) };
          appCtx.addTransaction(savedTx);
          const nextDue = advanceDate(today, r.frequency);
          await updateRecurringNextDue(r.id, nextDue);
          appCtx.updateRecurringLocal(r.id, { next_due: nextDue });
          autoLogged++;

          if (r.type === "expense") {
            try {
              await alertAutoLoggedExpense({
                expense: savedTx,
                transactions: knownTransactions,
                accounts,
                categories,
                budgets,
                exchangeRate,
              });
            } catch (alertError) {
              console.warn("Spend alert failed", alertError);
            }
          }

          knownTransactions = [savedTx, ...knownTransactions];
        } catch (e) { console.warn("Recurring log failed", e); }
      }

      try {
        await notifyMidMonthUsdFeel({
          transactions: knownTransactions,
          accounts,
          exchangeRate,
          walletTransfers,
        });
      } catch (usdFeelError) {
        console.warn("USD feel mid-month alert failed", usdFeelError);
      }

      if (hasMultiCurrency) {
        appCtx.refreshExchangeRate();
      }

      // Fetch gold price in EGP if there are gold assets
      if (goldAssets.length > 0) {
        appCtx.refreshGoldPrice();
      }

      setIsLoading(false);

      // Schedule 12-hour reminder notification
      setupReminderNotification(
        i18n.t("notifications.reminderTitle"),
        i18n.t("notifications.reminderBody")
      );
    }
    init();
  }, []);

  if (isLoading) return <LoadingOverlay />;

  return (
    <LanguageProvider initialLanguage={initialLanguage}>
      <SecurityWrapper>
        <AndroidWidgetSync />
        <NavigationContainer>
          <Stack.Navigator
            screenOptions={{
              cardStyle: { backgroundColor: colors.gray100 },
              headerStyle: {
                backgroundColor: colors.primary800,
                elevation: 0,
                shadowOpacity: 0,
              },
              headerTintColor: colors.gray800,
              headerTitleStyle: {
                fontWeight: "700",
                fontSize: 20,
              },
              gestureEnabled: true,
              cardStyleInterpolator: CardStyleInterpolators.forFadeFromCenter,
            }}
          >
            <Stack.Screen
              name="ExpensesOverview"
              component={ExpensesOverview}
              options={{ headerShown: false }}
            />
            <Stack.Screen
              name="ManageTransaction"
              component={ManageTransaction}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="ManageAccount"
              component={ManageAccount}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="ManageCategories"
              component={ManageCategories}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="MonthlyReport"
              component={MonthlyReport}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="SavingsGoals"
              component={SavingsGoals}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="RecurringTransactions"
              component={RecurringTransactions}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="BillReminders"
              component={BillReminders}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="DebtTracker"
              component={DebtTracker}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="Subscriptions"
              component={Subscriptions}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="NetWorthHistory"
              component={NetWorthHistory}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="SavingsWallets"
              component={SavingsWallets}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="AccountDetail"
              component={AccountDetail}
              options={{
                ...TransitionPresets.SlideFromRightIOS,
                gestureEnabled: true,
              }}
            />
            <Stack.Screen
              name="BudgetDashboard"
              component={BudgetDashboard}
              options={{
                ...TransitionPresets.SlideFromRightIOS,
                gestureEnabled: true,
              }}
            />
            <Stack.Screen
              name="SplitBills"
              component={SplitBills}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="Settings"
              component={Settings}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
            <Stack.Screen
              name="AskSpendWise"
              component={AskSpendWise}
              options={{
                ...TransitionPresets.ModalSlideFromBottomIOS,
                gestureEnabled: true,
                gestureDirection: "vertical",
              }}
            />
          </Stack.Navigator>
        </NavigationContainer>
      </SecurityWrapper>
    </LanguageProvider>
  );
}

async function notifyMidMonthUsdFeel({
  transactions,
  accounts,
  exchangeRate,
  walletTransfers,
}) {
  const now = new Date();
  const lastNotifiedMonth = await AsyncStorage.getItem(MID_MONTH_ALERT_KEY);
  const walletLinkedTxIds = new Set();
  (walletTransfers || []).forEach((wt) => {
    if (wt.linked_transaction_id != null) walletLinkedTxIds.add(wt.linked_transaction_id);
  });

  const comparison = compareMidMonth({
    transactions,
    accounts,
    exchangeRate,
    walletLinkedTxIds,
    now,
  });

  if (!shouldSendMidMonthAlert({ now, lastNotifiedMonth, comparison })) return;

  const converted = `$${Number(comparison.thisConverted || 0).toFixed(2)}`;
  const spent =
    comparison.thisSpentUsd == null
      ? null
      : `$${Number(comparison.thisSpentUsd).toFixed(2)}`;

  let body;
  if (comparison.convertedAhead && comparison.spentAhead && spent) {
    body = i18n.t("notifications.usdFeelBoth", { converted, spent });
  } else if (comparison.convertedAhead) {
    body = i18n.t("notifications.usdFeelConverted", { amount: converted });
  } else {
    body = i18n.t("notifications.usdFeelSpent", { amount: spent || converted });
  }

  const sent = await notifySpendAlert({
    title: i18n.t("notifications.usdFeelTitle"),
    body,
  });
  if (sent) {
    await AsyncStorage.setItem(MID_MONTH_ALERT_KEY, midMonthAlertMonthKey(now));
  }
}

async function notifyDueBills(bills) {
  const now = new Date();
  const today = getLocalDateString(now);
  const storageKey = `spendwise.billNotified.${today}`;
  let notifiedIds = [];
  try {
    const raw = await AsyncStorage.getItem(storageKey);
    const parsed = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) notifiedIds = parsed;
  } catch {
    notifiedIds = [];
  }

  const lastNotifiedMap = {};
  notifiedIds.forEach((id) => {
    lastNotifiedMap[id] = true;
  });

  const dueBills = billsToNotify(bills, now, lastNotifiedMap);
  const todayDay = now.getDate();
  let changed = false;

  for (const bill of dueBills) {
    const dueToday = Number(bill.due_day) === todayDay;
    const title = i18n.t(
      dueToday
        ? "notifications.billDueTodayTitle"
        : "notifications.billDueTomorrowTitle"
    );
    const body = i18n.t(
      dueToday
        ? "notifications.billDueTodayBody"
        : "notifications.billDueTomorrowBody",
      { name: bill.name }
    );
    const sent = await notifySpendAlert({ title, body });
    if (sent) {
      notifiedIds.push(bill.id);
      changed = true;
    }
  }

  if (changed) {
    await AsyncStorage.setItem(storageKey, JSON.stringify(notifiedIds));
  }
}

async function alertAutoLoggedExpense({
  expense,
  transactions,
  accounts,
  categories,
  budgets,
  exchangeRate,
}) {
  await runNewExpenseAlert({
    expense,
    history: transactions,
    accounts,
    exchangeRate,
    budgets,
    categories,
    t: i18n.t.bind(i18n),
    language: i18n.language,
  });
}

function ThemedStatusBar() {
  const scheme = useColorScheme();
  return <StatusBar style={scheme === "dark" ? "light" : "dark"} />;
}

export default function App() {
  const [initialLanguage, setInitialLanguage] = useState(null);

  useEffect(() => {
    async function loadLanguage() {
      const stored = await AsyncStorage.getItem(LANG_STORAGE_KEY);
      const lang = stored || "en";
      // Apply RTL before any screen renders
      const needsRTL = lang === "ar";
      if (I18nManager.isRTL !== needsRTL) {
        I18nManager.forceRTL(needsRTL);
      }
      await i18n.changeLanguage(lang);
      setInitialLanguage(lang);
    }
    loadLanguage();
  }, []);

  if (!initialLanguage) return null;

  return (
    <SafeAreaProvider>
      <ThemedStatusBar />
      <I18nextProvider i18n={i18n}>
        <ThemeProvider>
          <AppContextProvider>
            <Root initialLanguage={initialLanguage} />
          </AppContextProvider>
        </ThemeProvider>
      </I18nextProvider>
    </SafeAreaProvider>
  );
}
