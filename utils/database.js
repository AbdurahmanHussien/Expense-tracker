import * as SQLite from "expo-sqlite";
import { parseLocalDate } from "./date";

let db;

export const DEFAULT_CATEGORIES = [
  { name: "Food & Dining", icon: "restaurant", color: "#FF6B6B" },
  { name: "Transport", icon: "car", color: "#4ECDC4" },
  { name: "Shopping", icon: "bag-handle", color: "#45B7D1" },
  { name: "Bills & Utilities", icon: "receipt", color: "#FFA07A" },
  { name: "Entertainment", icon: "film", color: "#BB8FCE" },
  { name: "Health", icon: "medical", color: "#58D68D" },
  { name: "Education", icon: "school", color: "#F7DC6F" },
  { name: "Other", icon: "ellipsis-horizontal-circle", color: "#ADB5BD" },
];

export async function initDB() {
  db = await SQLite.openDatabaseAsync("expenses.db");
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      initial_balance REAL NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'ellipsis-horizontal-circle',
      color TEXT NOT NULL DEFAULT '#ADB5BD',
      is_default INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK(type IN ('expense','income','transfer')),
      description TEXT NOT NULL,
      amount REAL NOT NULL,
      date TEXT NOT NULL,
      account_id INTEGER NOT NULL,
      transfer_to_account_id INTEGER,
      FOREIGN KEY (account_id) REFERENCES accounts(id),
      FOREIGN KEY (transfer_to_account_id) REFERENCES accounts(id)
    );
  `);

  // Migrations — each wrapped in try/catch so re-runs on existing DB are safe
  try {
    await db.execAsync(
      "ALTER TABLE transactions ADD COLUMN category_id INTEGER REFERENCES categories(id)"
    );
  } catch { }

  try {
    await db.execAsync(
      "ALTER TABLE accounts ADD COLUMN currency TEXT NOT NULL DEFAULT 'EGP'"
    );
  } catch { }

  try {
    await db.execAsync(
      "ALTER TABLE transactions ADD COLUMN received_amount REAL"
    );
  } catch { }

  // Budgets table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS budgets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        category_id INTEGER NOT NULL UNIQUE,
        monthly_limit REAL NOT NULL,
        FOREIGN KEY (category_id) REFERENCES categories(id)
      );
    `);
  } catch { }

  // Savings goals table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS savings_goals (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'flag',
        color TEXT NOT NULL DEFAULT '#4ECDC4',
        target_amount REAL NOT NULL,
        saved_amount REAL NOT NULL DEFAULT 0,
        deadline TEXT,
        created_at TEXT NOT NULL
      );
    `);
  } catch { }

  // Recurring transactions table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS recurring_transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        type TEXT NOT NULL CHECK(type IN ('expense','income','transfer')),
        description TEXT NOT NULL,
        amount REAL NOT NULL,
        account_id INTEGER NOT NULL,
        transfer_to_account_id INTEGER,
        category_id INTEGER,
        frequency TEXT NOT NULL CHECK(frequency IN ('daily','weekly','monthly')),
        next_due TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      );
    `);
  } catch { }

  // Bill reminders table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS bill_reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        amount REAL NOT NULL DEFAULT 0,
        icon TEXT NOT NULL DEFAULT 'receipt',
        color TEXT NOT NULL DEFAULT '#FF6B6B',
        due_day INTEGER NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1
      );
    `);
  } catch { }

  try {
    await db.execAsync("ALTER TABLE bill_reminders ADD COLUMN last_paid_month TEXT");
  } catch { }

  // Transaction photos table (receipts)
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS transaction_photos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_id INTEGER NOT NULL,
        photo_uri TEXT NOT NULL,
        created_at TEXT NOT NULL,
        FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
      );
    `);
  } catch { }

  // Tags table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS tags (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL UNIQUE,
        color TEXT NOT NULL DEFAULT '#6366F1'
      );
    `);
  } catch { }

  // Transaction-Tags junction table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS transaction_tags (
        transaction_id INTEGER NOT NULL,
        tag_id INTEGER NOT NULL,
        PRIMARY KEY (transaction_id, tag_id),
        FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
        FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
      );
    `);
  } catch { }

  // Templates table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS templates (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('expense','income','transfer')),
        description TEXT,
        amount REAL,
        account_id INTEGER,
        transfer_to_account_id INTEGER,
        category_id INTEGER,
        icon TEXT NOT NULL DEFAULT 'flash',
        color TEXT NOT NULL DEFAULT '#6366F1',
        use_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `);
  } catch { }

  // Debts table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS debts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        person_name TEXT NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('lent','borrowed')),
        total_amount REAL NOT NULL,
        remaining_amount REAL NOT NULL,
        due_date TEXT,
        notes TEXT,
        icon TEXT NOT NULL DEFAULT 'person',
        color TEXT NOT NULL DEFAULT '#F59E0B',
        is_settled INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL
      );
    `);
  } catch { }

  // Transaction splits table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS transaction_splits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        transaction_id INTEGER NOT NULL,
        person_name TEXT NOT NULL,
        amount REAL NOT NULL,
        is_settled INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE
      );
    `);
  } catch { }

  try {
    await db.execAsync("ALTER TABLE transactions ADD COLUMN notes TEXT");
  } catch { }

  try {
    await db.execAsync(
      "ALTER TABLE recurring_transactions ADD COLUMN is_subscription INTEGER NOT NULL DEFAULT 0"
    );
  } catch { }

  // Savings wallets table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS savings_wallets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        icon TEXT NOT NULL DEFAULT 'wallet',
        color TEXT NOT NULL DEFAULT '#4ECDC4',
        target_amount REAL,
        created_at TEXT NOT NULL
      );
    `);
  } catch { }

  // Wallet transfers (deposits & withdrawals)
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS wallet_transfers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        wallet_id INTEGER NOT NULL,
        account_id INTEGER NOT NULL,
        type TEXT NOT NULL CHECK(type IN ('deposit','withdraw')),
        amount REAL NOT NULL,
        date TEXT NOT NULL,
        notes TEXT,
        linked_transaction_id INTEGER,
        created_at TEXT NOT NULL,
        FOREIGN KEY (wallet_id) REFERENCES savings_wallets(id) ON DELETE CASCADE,
        FOREIGN KEY (account_id) REFERENCES accounts(id)
      );
    `);
  } catch { }

  try {
    await db.execAsync(
      "ALTER TABLE wallet_transfers ADD COLUMN linked_transaction_id INTEGER"
    );
  } catch { }

  // Gold assets table
  try {
    await db.execAsync(`
      CREATE TABLE IF NOT EXISTS gold_assets (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        wallet_id INTEGER NOT NULL,
        name TEXT NOT NULL DEFAULT 'سبيكة',
        grams REAL NOT NULL,
        karat INTEGER NOT NULL DEFAULT 21,
        purchase_date TEXT NOT NULL,
        notes TEXT,
        created_at TEXT NOT NULL,
        FOREIGN KEY (wallet_id) REFERENCES savings_wallets(id) ON DELETE CASCADE
      );
    `);
  } catch { }

  return db;
}

// ─── Categories ────────────────────────────────────────────────────────────

export async function fetchCategories() {
  return await db.getAllAsync("SELECT * FROM categories ORDER BY is_default DESC, id ASC");
}

export async function insertCategory(name, icon, color, isDefault = false) {
  const result = await db.runAsync(
    "INSERT INTO categories (name, icon, color, is_default) VALUES (?, ?, ?, ?)",
    name,
    icon,
    color,
    isDefault ? 1 : 0
  );
  return result.lastInsertRowId;
}

export async function updateCategory(id, name, icon, color) {
  await db.runAsync(
    "UPDATE categories SET name = ?, icon = ?, color = ? WHERE id = ?",
    name,
    icon,
    color,
    id
  );
}

export async function deleteCategory(id) {
  await db.runAsync("DELETE FROM categories WHERE id = ?", id);
  // Unlink transactions that used this category
  await db.runAsync(
    "UPDATE transactions SET category_id = NULL WHERE category_id = ?",
    id
  );
}

// ─── Accounts ──────────────────────────────────────────────────────────────

export async function insertAccount(name, initialBalance, currency = "EGP") {
  const result = await db.runAsync(
    "INSERT INTO accounts (name, initial_balance, currency) VALUES (?, ?, ?)",
    name,
    initialBalance,
    currency
  );
  return result.lastInsertRowId;
}

export async function fetchAccounts() {
  return await db.getAllAsync("SELECT * FROM accounts ORDER BY id ASC");
}

export async function updateAccount(id, name, initialBalance, currency = "EGP") {
  await db.runAsync(
    "UPDATE accounts SET name = ?, initial_balance = ?, currency = ? WHERE id = ?",
    name,
    initialBalance,
    currency,
    id
  );
}

export async function deleteAccount(id) {
  await db.runAsync("DELETE FROM accounts WHERE id = ?", id);
}

// ─── Transactions ──────────────────────────────────────────────────────────

export async function insertTransaction(tx) {
  const result = await db.runAsync(
    "INSERT INTO transactions (type, description, amount, date, account_id, transfer_to_account_id, category_id, received_amount, notes) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
    tx.type,
    tx.description,
    tx.amount,
    tx.date,
    tx.account_id,
    tx.transfer_to_account_id || null,
    tx.category_id || null,
    tx.received_amount ?? null,
    tx.notes ?? null
  );
  return result.lastInsertRowId;
}

export async function fetchTransactions() {
  const rows = await db.getAllAsync(
    "SELECT * FROM transactions ORDER BY date DESC, id DESC"
  );
  return rows.map((row) => ({
    ...row,
    date: parseLocalDate(row.date),
  }));
}

export async function updateTransaction(id, tx) {
  await db.runAsync(
    "UPDATE transactions SET type = ?, description = ?, amount = ?, date = ?, account_id = ?, transfer_to_account_id = ?, category_id = ?, received_amount = ?, notes = ? WHERE id = ?",
    tx.type,
    tx.description,
    tx.amount,
    tx.date,
    tx.account_id,
    tx.transfer_to_account_id || null,
    tx.category_id || null,
    tx.received_amount ?? null,
    tx.notes ?? null,
    id
  );
}

export async function deleteTransaction(id) {
  await db.runAsync("DELETE FROM transactions WHERE id = ?", id);
}

export async function countTransactionsForAccount(accountId) {
  const result = await db.getFirstAsync(
    "SELECT COUNT(*) as count FROM transactions WHERE account_id = ? OR transfer_to_account_id = ?",
    accountId,
    accountId
  );
  return result?.count || 0;
}

// ─── Budgets ───────────────────────────────────────────────────────────────

export async function fetchBudgets() {
  return await db.getAllAsync("SELECT * FROM budgets ORDER BY id ASC");
}

export async function upsertBudget(categoryId, monthlyLimit) {
  await db.runAsync(
    `INSERT INTO budgets (category_id, monthly_limit) VALUES (?, ?)
     ON CONFLICT(category_id) DO UPDATE SET monthly_limit = excluded.monthly_limit`,
    categoryId,
    monthlyLimit
  );
}

export async function deleteBudget(categoryId) {
  await db.runAsync("DELETE FROM budgets WHERE category_id = ?", categoryId);
}

export async function checkpointDB() {
  try {
    await db.execAsync("PRAGMA wal_checkpoint(FULL);");
  } catch (error) {
    console.log("Checkpoint failed", error);
  }
}

// ─── Savings Goals ─────────────────────────────────────────────────────────

export async function fetchGoals() {
  return await db.getAllAsync("SELECT * FROM savings_goals ORDER BY created_at DESC");
}

export async function insertGoal(name, icon, color, targetAmount, savedAmount, deadline) {
  const result = await db.runAsync(
    "INSERT INTO savings_goals (name, icon, color, target_amount, saved_amount, deadline, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    name, icon, color, targetAmount, savedAmount, deadline || null,
    new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function updateGoal(id, name, icon, color, targetAmount, savedAmount, deadline) {
  await db.runAsync(
    "UPDATE savings_goals SET name = ?, icon = ?, color = ?, target_amount = ?, saved_amount = ?, deadline = ? WHERE id = ?",
    name, icon, color, targetAmount, savedAmount, deadline || null, id
  );
}

export async function deleteGoal(id) {
  await db.runAsync("DELETE FROM savings_goals WHERE id = ?", id);
}

export async function closeDB() {
  if (db) {
    try {
      await db.closeAsync();
    } catch (e) {
      console.log("Error closing DB", e);
    }
  }
}

// ─── Recurring Transactions ────────────────────────────────────────────────

export async function fetchRecurring() {
  return await db.getAllAsync("SELECT * FROM recurring_transactions ORDER BY next_due ASC");
}

export async function insertRecurring(r) {
  const isSub = r.is_subscription ? 1 : 0;
  const result = await db.runAsync(
    "INSERT INTO recurring_transactions (type, description, amount, account_id, transfer_to_account_id, category_id, frequency, next_due, is_active, is_subscription) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)",
    r.type, r.description, r.amount, r.account_id,
    r.transfer_to_account_id || null, r.category_id || null,
    r.frequency, r.next_due, isSub
  );
  return result.lastInsertRowId;
}

export async function updateRecurring(id, r) {
  const isSub = r.is_subscription ? 1 : 0;
  await db.runAsync(
    "UPDATE recurring_transactions SET type=?, description=?, amount=?, account_id=?, transfer_to_account_id=?, category_id=?, frequency=?, next_due=?, is_active=?, is_subscription=? WHERE id=?",
    r.type, r.description, r.amount, r.account_id,
    r.transfer_to_account_id || null, r.category_id || null,
    r.frequency, r.next_due, r.is_active ? 1 : 0, isSub, id
  );
}

export async function updateRecurringNextDue(id, nextDue) {
  await db.runAsync("UPDATE recurring_transactions SET next_due=? WHERE id=?", nextDue, id);
}

export async function deleteRecurring(id) {
  await db.runAsync("DELETE FROM recurring_transactions WHERE id=?", id);
}

// ─── Bill Reminders ────────────────────────────────────────────────────────

export async function fetchBills() {
  return await db.getAllAsync("SELECT * FROM bill_reminders ORDER BY due_day ASC");
}

export async function insertBill(b) {
  const result = await db.runAsync(
    "INSERT INTO bill_reminders (name, amount, icon, color, due_day, is_active) VALUES (?, ?, ?, ?, ?, 1)",
    b.name, b.amount, b.icon, b.color, b.due_day
  );
  return result.lastInsertRowId;
}

export async function updateBill(id, b) {
  await db.runAsync(
    "UPDATE bill_reminders SET name=?, amount=?, icon=?, color=?, due_day=?, is_active=? WHERE id=?",
    b.name, b.amount, b.icon, b.color, b.due_day, b.is_active ? 1 : 0, id
  );
}

export async function deleteBill(id) {
  await db.runAsync("DELETE FROM bill_reminders WHERE id=?", id);
}

export async function markBillPaidMonth(id, yyyyMm) {
  await db.runAsync(
    "UPDATE bill_reminders SET last_paid_month=? WHERE id=?",
    yyyyMm,
    id
  );
}

// ─── Transaction Photos (Receipts) ─────────────────────────────────────────

export async function fetchPhotosForTransaction(transactionId) {
  return await db.getAllAsync(
    "SELECT * FROM transaction_photos WHERE transaction_id = ? ORDER BY created_at DESC",
    transactionId
  );
}

export async function insertPhoto(transactionId, photoUri) {
  const result = await db.runAsync(
    "INSERT INTO transaction_photos (transaction_id, photo_uri, created_at) VALUES (?, ?, ?)",
    transactionId, photoUri, new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function deletePhoto(id) {
  await db.runAsync("DELETE FROM transaction_photos WHERE id = ?", id);
}

export async function deletePhotosForTransaction(transactionId) {
  await db.runAsync("DELETE FROM transaction_photos WHERE transaction_id = ?", transactionId);
}

export async function fetchTransactionsWithPhotos() {
  return await db.getAllAsync(
    "SELECT DISTINCT transaction_id FROM transaction_photos"
  );
}

// ─── Tags ──────────────────────────────────────────────────────────────────

export async function fetchTags() {
  return await db.getAllAsync("SELECT * FROM tags ORDER BY name ASC");
}

export async function insertTag(name, color) {
  const result = await db.runAsync(
    "INSERT INTO tags (name, color) VALUES (?, ?)",
    name, color
  );
  return result.lastInsertRowId;
}

export async function updateTag(id, name, color) {
  await db.runAsync("UPDATE tags SET name = ?, color = ? WHERE id = ?", name, color, id);
}

export async function deleteTag(id) {
  await db.runAsync("DELETE FROM tags WHERE id = ?", id);
}

export async function fetchTagsForTransaction(transactionId) {
  return await db.getAllAsync(
    "SELECT t.* FROM tags t INNER JOIN transaction_tags tt ON t.id = tt.tag_id WHERE tt.transaction_id = ?",
    transactionId
  );
}

export async function setTagsForTransaction(transactionId, tagIds) {
  await db.runAsync("DELETE FROM transaction_tags WHERE transaction_id = ?", transactionId);
  for (const tagId of tagIds) {
    await db.runAsync(
      "INSERT OR IGNORE INTO transaction_tags (transaction_id, tag_id) VALUES (?, ?)",
      transactionId, tagId
    );
  }
}

export async function fetchAllTransactionTags() {
  return await db.getAllAsync("SELECT * FROM transaction_tags");
}

// ─── Templates ─────────────────────────────────────────────────────────────

export async function fetchTemplates() {
  return await db.getAllAsync("SELECT * FROM templates ORDER BY use_count DESC, created_at DESC");
}

export async function insertTemplate(t) {
  const result = await db.runAsync(
    "INSERT INTO templates (name, type, description, amount, account_id, transfer_to_account_id, category_id, icon, color, use_count, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
    t.name, t.type, t.description || null, t.amount || null,
    t.account_id || null, t.transfer_to_account_id || null,
    t.category_id || null, t.icon || "flash", t.color || "#6366F1",
    new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function updateTemplate(id, t) {
  await db.runAsync(
    "UPDATE templates SET name=?, type=?, description=?, amount=?, account_id=?, transfer_to_account_id=?, category_id=?, icon=?, color=? WHERE id=?",
    t.name, t.type, t.description || null, t.amount || null,
    t.account_id || null, t.transfer_to_account_id || null,
    t.category_id || null, t.icon || "flash", t.color || "#6366F1", id
  );
}

export async function deleteTemplate(id) {
  await db.runAsync("DELETE FROM templates WHERE id=?", id);
}

export async function incrementTemplateUseCount(id) {
  await db.runAsync("UPDATE templates SET use_count = use_count + 1 WHERE id=?", id);
}

// ─── Debts ─────────────────────────────────────────────────────────────────

export async function fetchDebts() {
  return await db.getAllAsync("SELECT * FROM debts ORDER BY is_settled ASC, created_at DESC");
}

export async function insertDebt(d) {
  const result = await db.runAsync(
    "INSERT INTO debts (person_name, type, total_amount, remaining_amount, due_date, notes, icon, color, is_settled, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)",
    d.person_name, d.type, d.total_amount, d.remaining_amount ?? d.total_amount,
    d.due_date || null, d.notes || null, d.icon || "person", d.color || "#F59E0B",
    new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function updateDebt(id, d) {
  await db.runAsync(
    "UPDATE debts SET person_name=?, type=?, total_amount=?, remaining_amount=?, due_date=?, notes=?, icon=?, color=?, is_settled=? WHERE id=?",
    d.person_name, d.type, d.total_amount, d.remaining_amount,
    d.due_date || null, d.notes || null, d.icon || "person", d.color || "#F59E0B",
    d.is_settled ? 1 : 0, id
  );
}

export async function deleteDebt(id) {
  await db.runAsync("DELETE FROM debts WHERE id=?", id);
}

// ─── Transaction Splits ───────────────────────────────────────────────────

export async function fetchSplitsForTransaction(transactionId) {
  return await db.getAllAsync(
    "SELECT * FROM transaction_splits WHERE transaction_id = ? ORDER BY id ASC",
    transactionId
  );
}

export async function setSplitsForTransaction(transactionId, splits) {
  await db.runAsync("DELETE FROM transaction_splits WHERE transaction_id = ?", transactionId);
  for (const s of splits) {
    await db.runAsync(
      "INSERT INTO transaction_splits (transaction_id, person_name, amount, is_settled) VALUES (?, ?, ?, ?)",
      transactionId, s.person_name, s.amount, s.is_settled ? 1 : 0
    );
  }
}

export async function updateSplitSettled(id, isSettled) {
  await db.runAsync("UPDATE transaction_splits SET is_settled = ? WHERE id = ?", isSettled ? 1 : 0, id);
}

export async function deleteSplitsForTransaction(transactionId) {
  await db.runAsync("DELETE FROM transaction_splits WHERE transaction_id = ?", transactionId);
}

export async function fetchAllTransactionSplits() {
  return await db.getAllAsync("SELECT * FROM transaction_splits");
}

// ─── Savings Wallets ────────────────────────────────────────────────────────

export async function fetchSavingsWallets() {
  return await db.getAllAsync("SELECT * FROM savings_wallets ORDER BY created_at DESC");
}

export async function insertSavingsWallet(w) {
  const result = await db.runAsync(
    "INSERT INTO savings_wallets (name, icon, color, target_amount, created_at) VALUES (?, ?, ?, ?, ?)",
    w.name, w.icon || "wallet", w.color || "#4ECDC4",
    w.target_amount ?? null, new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function updateSavingsWallet(id, w) {
  await db.runAsync(
    "UPDATE savings_wallets SET name=?, icon=?, color=?, target_amount=? WHERE id=?",
    w.name, w.icon || "wallet", w.color || "#4ECDC4",
    w.target_amount ?? null, id
  );
}

export async function deleteSavingsWallet(id) {
  await db.runAsync("DELETE FROM wallet_transfers WHERE wallet_id = ?", id);
  await db.runAsync("DELETE FROM savings_wallets WHERE id = ?", id);
}

// ─── Wallet Transfers ───────────────────────────────────────────────────────

export async function fetchWalletTransfers() {
  return await db.getAllAsync("SELECT * FROM wallet_transfers ORDER BY date DESC, id DESC");
}

export async function fetchWalletTransfersForWallet(walletId) {
  return await db.getAllAsync(
    "SELECT * FROM wallet_transfers WHERE wallet_id = ? ORDER BY date DESC, id DESC",
    walletId
  );
}

export async function insertWalletTransfer(t) {
  const result = await db.runAsync(
    "INSERT INTO wallet_transfers (wallet_id, account_id, type, amount, date, notes, linked_transaction_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    t.wallet_id, t.account_id, t.type, t.amount,
    t.date, t.notes || null, t.linked_transaction_id ?? null,
    new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function deleteWalletTransfer(id) {
  await db.runAsync("DELETE FROM wallet_transfers WHERE id = ?", id);
}

// ─── Gold Assets ────────────────────────────────────────────────────────────

export async function fetchGoldAssets() {
  return await db.getAllAsync("SELECT * FROM gold_assets ORDER BY created_at DESC");
}

export async function insertGoldAsset(g) {
  const result = await db.runAsync(
    "INSERT INTO gold_assets (wallet_id, name, grams, karat, purchase_date, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
    g.wallet_id, g.name || "سبيكة", g.grams, g.karat,
    g.purchase_date, g.notes || null, new Date().toISOString()
  );
  return result.lastInsertRowId;
}

export async function updateGoldAsset(id, g) {
  await db.runAsync(
    "UPDATE gold_assets SET name=?, grams=?, karat=?, purchase_date=?, notes=? WHERE id=?",
    g.name || "سبيكة", g.grams, g.karat,
    g.purchase_date, g.notes || null, id
  );
}

export async function deleteGoldAsset(id) {
  await db.runAsync("DELETE FROM gold_assets WHERE id = ?", id);
}
