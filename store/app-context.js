import { createContext, useCallback, useMemo, useReducer, useState } from "react";
import { fetchUsdToEgpRate, isExchangeRateStale } from "../utils/currency";
import { fetchGoldPriceEgpPerOz } from "../utils/goldPrice";

export const AppContext = createContext({
  transactions: [],
  accounts: [],
  categories: [],
  budgets: [],
  exchangeRate: null,
  exchangeRateLoading: false,
  exchangeRateError: false,
  addTransaction: (txData) => { },
  setTransactions: (transactions) => { },
  deleteTransaction: (id) => { },
  updateTransaction: (id, txData) => { },
  addAccount: (accountData) => { },
  setAccounts: (accounts) => { },
  deleteAccount: (id) => { },
  updateAccount: (id, accountData) => { },
  getAccountBalance: (accountId) => 0,
  addCategory: (categoryData) => { },
  setCategories: (categories) => { },
  deleteCategory: (id) => { },
  updateCategory: (id, categoryData) => { },
  setBudgets: (budgets) => { },
  upsertBudget: (categoryId, monthlyLimit) => { },
  deleteBudget: (categoryId) => { },
  goals: [],
  setGoals: (goals) => { },
  addGoal: (goalData) => { },
  updateGoalLocal: (id, goalData) => { },
  deleteGoalLocal: (id) => { },
  recurring: [],
  setRecurring: (items) => { },
  addRecurring: (item) => { },
  updateRecurringLocal: (id, data) => { },
  deleteRecurringLocal: (id) => { },
  bills: [],
  setBills: (items) => { },
  addBill: (item) => { },
  updateBillLocal: (id, data) => { },
  deleteBillLocal: (id) => { },
  tags: [],
  setTags: (items) => { },
  addTag: (item) => { },
  updateTagLocal: (id, data) => { },
  deleteTagLocal: (id) => { },
  templates: [],
  setTemplates: (items) => { },
  addTemplate: (item) => { },
  updateTemplateLocal: (id, data) => { },
  deleteTemplateLocal: (id) => { },
  debts: [],
  setDebts: (items) => { },
  addDebt: (item) => { },
  updateDebtLocal: (id, data) => { },
  deleteDebtLocal: (id) => { },
  savingsWallets: [],
  setSavingsWallets: (items) => { },
  addSavingsWallet: (item) => { },
  updateSavingsWalletLocal: (id, data) => { },
  deleteSavingsWalletLocal: (id) => { },
  walletTransfers: [],
  setWalletTransfers: (items) => { },
  addWalletTransfer: (item) => { },
  deleteWalletTransferLocal: (id) => { },
  goldAssets: [],
  setGoldAssets: (items) => { },
  addGoldAsset: (item) => { },
  updateGoldAssetLocal: (id, data) => { },
  deleteGoldAssetLocal: (id) => { },
  goldPriceEgpPerOz: null,
  goldPriceLoading: false,
  goldPriceError: false,
  refreshGoldPrice: async () => { },
  refreshExchangeRate: async () => { },
});

function transactionsReducer(state, action) {
  switch (action.type) {
    case "ADD":
      return [action.payload, ...state];
    case "SET":
      return action.payload;
    case "DELETE":
      return state.filter((tx) => tx.id !== action.payload);
    case "UPDATE": {
      const index = state.findIndex((tx) => tx.id === action.payload.id);
      if (index === -1) return state;
      const updated = { ...state[index], ...action.payload.data };
      const newState = [...state];
      newState[index] = updated;
      return newState;
    }
    default:
      return state;
  }
}

function accountsReducer(state, action) {
  switch (action.type) {
    case "ADD":
      return [...state, action.payload];
    case "SET":
      return action.payload;
    case "DELETE":
      return state.filter((acc) => acc.id !== action.payload);
    case "UPDATE": {
      const index = state.findIndex((acc) => acc.id === action.payload.id);
      if (index === -1) return state;
      const updated = { ...state[index], ...action.payload.data };
      const newState = [...state];
      newState[index] = updated;
      return newState;
    }
    default:
      return state;
  }
}

function categoriesReducer(state, action) {
  switch (action.type) {
    case "ADD":
      return [...state, action.payload];
    case "SET":
      return action.payload;
    case "DELETE":
      return state.filter((cat) => cat.id !== action.payload);
    case "UPDATE": {
      const index = state.findIndex((cat) => cat.id === action.payload.id);
      if (index === -1) return state;
      const updated = { ...state[index], ...action.payload.data };
      const newState = [...state];
      newState[index] = updated;
      return newState;
    }
    default:
      return state;
  }
}

function budgetsReducer(state, action) {
  switch (action.type) {
    case "SET":
      return action.payload;
    case "UPSERT": {
      const index = state.findIndex((b) => b.category_id === action.payload.category_id);
      if (index === -1) return [...state, action.payload];
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload };
      return newState;
    }
    case "DELETE":
      return state.filter((b) => b.category_id !== action.payload);
    default:
      return state;
  }
}

function goalsReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "UPDATE": {
      const index = state.findIndex((g) => g.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((g) => g.id !== action.payload);
    default: return state;
  }
}

function recurringReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "UPDATE": {
      const index = state.findIndex((r) => r.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((r) => r.id !== action.payload);
    default: return state;
  }
}

function billsReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [...state, action.payload];
    case "UPDATE": {
      const index = state.findIndex((b) => b.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((b) => b.id !== action.payload);
    default: return state;
  }
}

function tagsReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [...state, action.payload];
    case "UPDATE": {
      const index = state.findIndex((t) => t.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((t) => t.id !== action.payload);
    default: return state;
  }
}

function templatesReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "UPDATE": {
      const index = state.findIndex((t) => t.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((t) => t.id !== action.payload);
    default: return state;
  }
}

function debtsReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "UPDATE": {
      const index = state.findIndex((d) => d.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((d) => d.id !== action.payload);
    default: return state;
  }
}

function savingsWalletsReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "UPDATE": {
      const index = state.findIndex((w) => w.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((w) => w.id !== action.payload);
    default: return state;
  }
}

function walletTransfersReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "DELETE": return state.filter((wt) => wt.id !== action.payload);
    default: return state;
  }
}

function goldAssetsReducer(state, action) {
  switch (action.type) {
    case "SET": return action.payload;
    case "ADD": return [action.payload, ...state];
    case "UPDATE": {
      const index = state.findIndex((g) => g.id === action.payload.id);
      if (index === -1) return state;
      const newState = [...state];
      newState[index] = { ...newState[index], ...action.payload.data };
      return newState;
    }
    case "DELETE": return state.filter((g) => g.id !== action.payload);
    default: return state;
  }
}

export default function AppContextProvider({ children }) {
  const [transactionsState, txDispatch] = useReducer(transactionsReducer, []);
  const [accountsState, accDispatch] = useReducer(accountsReducer, []);
  const [categoriesState, catDispatch] = useReducer(categoriesReducer, []);
  const [budgetsState, budgetDispatch] = useReducer(budgetsReducer, []);
  const [goalsState, goalsDispatch] = useReducer(goalsReducer, []);
  const [recurringState, recurringDispatch] = useReducer(recurringReducer, []);
  const [billsState, billsDispatch] = useReducer(billsReducer, []);
  const [tagsState, tagsDispatch] = useReducer(tagsReducer, []);
  const [templatesState, templatesDispatch] = useReducer(templatesReducer, []);
  const [debtsState, debtsDispatch] = useReducer(debtsReducer, []);
  const [savingsWalletsState, swDispatch] = useReducer(savingsWalletsReducer, []);
  const [walletTransfersState, wtDispatch] = useReducer(walletTransfersReducer, []);
  const [goldAssetsState, gaDispatch] = useReducer(goldAssetsReducer, []);
  const [goldPriceEgpPerOz, setGoldPriceEgpPerOz] = useState(null);
  const [goldPriceLoading, setGoldPriceLoading] = useState(false);
  const [goldPriceError, setGoldPriceError] = useState(false);
  const [exchangeRate, setExchangeRate] = useState(null);
  const [exchangeRateLoading, setExchangeRateLoading] = useState(false);
  const [exchangeRateError, setExchangeRateError] = useState(false);

  async function refreshExchangeRate() {
    setExchangeRateLoading(true);
    setExchangeRateError(false);
    try {
      const rate = await fetchUsdToEgpRate();
      setExchangeRate(rate);
      // If rate came from stale cache, surface that to UI
      if (isExchangeRateStale()) {
        setExchangeRateError(true);
      }
    } catch {
      // No cached rate at all — total failure
      setExchangeRateError(true);
    } finally {
      setExchangeRateLoading(false);
    }
  }

  const addTransaction = useCallback((txData) => txDispatch({ type: "ADD", payload: txData }), []);
  const setTransactions = useCallback((txs) => txDispatch({ type: "SET", payload: txs }), []);
  const deleteTransaction = useCallback((id) => txDispatch({ type: "DELETE", payload: id }), []);
  const updateTransaction = useCallback((id, txData) => txDispatch({ type: "UPDATE", payload: { id, data: txData } }), []);

  const addAccount = useCallback((d) => accDispatch({ type: "ADD", payload: d }), []);
  const setAccounts = useCallback((d) => accDispatch({ type: "SET", payload: d }), []);
  const deleteAccount = useCallback((id) => accDispatch({ type: "DELETE", payload: id }), []);
  const updateAccount = useCallback((id, d) => accDispatch({ type: "UPDATE", payload: { id, data: d } }), []);

  const addCategory = useCallback((d) => catDispatch({ type: "ADD", payload: d }), []);
  const setCategories = useCallback((d) => catDispatch({ type: "SET", payload: d }), []);
  const deleteCategory = useCallback((id) => catDispatch({ type: "DELETE", payload: id }), []);
  const updateCategory = useCallback((id, d) => catDispatch({ type: "UPDATE", payload: { id, data: d } }), []);

  const setBudgets = useCallback((d) => budgetDispatch({ type: "SET", payload: d }), []);
  const upsertBudgetLocal = useCallback((catId, limit) => budgetDispatch({ type: "UPSERT", payload: { category_id: catId, monthly_limit: limit } }), []);
  const deleteBudgetLocal = useCallback((catId) => budgetDispatch({ type: "DELETE", payload: catId }), []);

  const setGoals = useCallback((d) => goalsDispatch({ type: "SET", payload: d }), []);
  const addGoal = useCallback((d) => goalsDispatch({ type: "ADD", payload: d }), []);
  const updateGoalLocal = useCallback((id, d) => goalsDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteGoalLocal = useCallback((id) => goalsDispatch({ type: "DELETE", payload: id }), []);

  const setRecurring = useCallback((d) => recurringDispatch({ type: "SET", payload: d }), []);
  const addRecurring = useCallback((d) => recurringDispatch({ type: "ADD", payload: d }), []);
  const updateRecurringLocal = useCallback((id, d) => recurringDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteRecurringLocal = useCallback((id) => recurringDispatch({ type: "DELETE", payload: id }), []);

  const setBills = useCallback((d) => billsDispatch({ type: "SET", payload: d }), []);
  const addBill = useCallback((d) => billsDispatch({ type: "ADD", payload: d }), []);
  const updateBillLocal = useCallback((id, d) => billsDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteBillLocal = useCallback((id) => billsDispatch({ type: "DELETE", payload: id }), []);

  const setTags = useCallback((d) => tagsDispatch({ type: "SET", payload: d }), []);
  const addTagLocal = useCallback((d) => tagsDispatch({ type: "ADD", payload: d }), []);
  const updateTagLocal = useCallback((id, d) => tagsDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteTagLocal = useCallback((id) => tagsDispatch({ type: "DELETE", payload: id }), []);

  const setTemplates = useCallback((d) => templatesDispatch({ type: "SET", payload: d }), []);
  const addTemplateLocal = useCallback((d) => templatesDispatch({ type: "ADD", payload: d }), []);
  const updateTemplateLocal = useCallback((id, d) => templatesDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteTemplateLocal = useCallback((id) => templatesDispatch({ type: "DELETE", payload: id }), []);

  const setDebts = useCallback((d) => debtsDispatch({ type: "SET", payload: d }), []);
  const addDebtLocal = useCallback((d) => debtsDispatch({ type: "ADD", payload: d }), []);
  const updateDebtLocal = useCallback((id, d) => debtsDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteDebtLocal = useCallback((id) => debtsDispatch({ type: "DELETE", payload: id }), []);

  const setSavingsWallets = useCallback((d) => swDispatch({ type: "SET", payload: d }), []);
  const addSavingsWallet = useCallback((d) => swDispatch({ type: "ADD", payload: d }), []);
  const updateSavingsWalletLocal = useCallback((id, d) => swDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteSavingsWalletLocal = useCallback((id) => swDispatch({ type: "DELETE", payload: id }), []);

  const setWalletTransfers = useCallback((d) => wtDispatch({ type: "SET", payload: d }), []);
  const addWalletTransfer = useCallback((d) => wtDispatch({ type: "ADD", payload: d }), []);
  const deleteWalletTransferLocal = useCallback((id) => wtDispatch({ type: "DELETE", payload: id }), []);

  const setGoldAssets = useCallback((d) => gaDispatch({ type: "SET", payload: d }), []);
  const addGoldAsset = useCallback((d) => gaDispatch({ type: "ADD", payload: d }), []);
  const updateGoldAssetLocal = useCallback((id, d) => gaDispatch({ type: "UPDATE", payload: { id, data: d } }), []);
  const deleteGoldAssetLocal = useCallback((id) => gaDispatch({ type: "DELETE", payload: id }), []);

  async function refreshGoldPrice() {
    setGoldPriceLoading(true);
    setGoldPriceError(false);
    try {
      const price = await fetchGoldPriceEgpPerOz();
      setGoldPriceEgpPerOz(price);
    } catch {
      setGoldPriceError(true);
    } finally {
      setGoldPriceLoading(false);
    }
  }

  // Recomputes only when accounts or transactions change — O(1) lookup for callers
  const accountBalanceMap = useMemo(() => {
    const map = {};
    accountsState.forEach((account) => {
      map[account.id] = account.initial_balance;
    });
    transactionsState.forEach((tx) => {
      if (tx.type === "income") {
        map[tx.account_id] = (map[tx.account_id] ?? 0) + tx.amount;
      } else if (tx.type === "expense") {
        map[tx.account_id] = (map[tx.account_id] ?? 0) - tx.amount;
      } else if (tx.type === "transfer") {
        map[tx.account_id] = (map[tx.account_id] ?? 0) - tx.amount;
        if (tx.transfer_to_account_id != null) {
          const received = tx.received_amount != null ? tx.received_amount : tx.amount;
          map[tx.transfer_to_account_id] = (map[tx.transfer_to_account_id] ?? 0) + received;
        }
      }
    });
    return map;
  }, [accountsState, transactionsState]);

  const getAccountBalance = useCallback(
    (accountId) => accountBalanceMap[accountId] ?? 0,
    [accountBalanceMap]
  );

  // IDs of transactions that were auto-created by savings wallet deposits/withdrawals.
  // These should be excluded from expense reports so wallet moves don't pollute spending stats.
  const walletLinkedTxIds = useMemo(() => {
    const ids = new Set();
    walletTransfersState.forEach((wt) => {
      if (wt.linked_transaction_id != null) ids.add(wt.linked_transaction_id);
    });
    return ids;
  }, [walletTransfersState]);

  const value = useMemo(() => ({
    transactions: transactionsState,
    accounts: accountsState,
    categories: categoriesState,
    budgets: budgetsState,
    exchangeRate,
    exchangeRateLoading,
    exchangeRateError,
    walletLinkedTxIds,
    addTransaction,
    setTransactions,
    deleteTransaction,
    updateTransaction,
    addAccount,
    setAccounts,
    deleteAccount,
    updateAccount,
    getAccountBalance,
    addCategory,
    setCategories,
    deleteCategory,
    updateCategory,
    setBudgets,
    upsertBudget: upsertBudgetLocal,
    deleteBudget: deleteBudgetLocal,
    goals: goalsState,
    setGoals,
    addGoal,
    updateGoalLocal,
    deleteGoalLocal,
    recurring: recurringState,
    setRecurring,
    addRecurring,
    updateRecurringLocal,
    deleteRecurringLocal,
    bills: billsState,
    setBills,
    addBill,
    updateBillLocal,
    deleteBillLocal,
    tags: tagsState,
    setTags,
    addTag: addTagLocal,
    updateTagLocal,
    deleteTagLocal,
    templates: templatesState,
    setTemplates,
    addTemplate: addTemplateLocal,
    updateTemplateLocal,
    deleteTemplateLocal,
    debts: debtsState,
    setDebts,
    addDebt: addDebtLocal,
    updateDebtLocal,
    deleteDebtLocal,
    savingsWallets: savingsWalletsState,
    setSavingsWallets,
    addSavingsWallet,
    updateSavingsWalletLocal,
    deleteSavingsWalletLocal,
    walletTransfers: walletTransfersState,
    setWalletTransfers,
    addWalletTransfer,
    deleteWalletTransferLocal,
    goldAssets: goldAssetsState,
    setGoldAssets,
    addGoldAsset,
    updateGoldAssetLocal,
    deleteGoldAssetLocal,
    goldPriceEgpPerOz,
    goldPriceLoading,
    goldPriceError,
    refreshGoldPrice,
    refreshExchangeRate,
  }), [
    transactionsState, accountsState, categoriesState, budgetsState,
    goalsState, recurringState, billsState, tagsState, templatesState, debtsState,
    savingsWalletsState, walletTransfersState, goldAssetsState,
    goldPriceEgpPerOz, goldPriceLoading, goldPriceError,
    exchangeRate, exchangeRateLoading, exchangeRateError,
    accountBalanceMap, walletLinkedTxIds,
  ]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
