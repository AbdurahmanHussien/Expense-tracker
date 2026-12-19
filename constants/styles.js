// ─────────────────────────────────────────────────────────────────────────────
// Palette: "Premium Violet & Gold"
//
// Light mode:  Crisp off-white background with a hint of violet. Primary is a 
//              deep luxurious violet. Accent is a warm amber gold.
//
// Dark mode:   Deep slate/indigo surfaces with glowing violet primary.
//              Gold accents shine against the dark. 
// ─────────────────────────────────────────────────────────────────────────────

const lightColors = {
  // Primary — Deep Violet
  primary50: "rgba(124, 58, 237, 0.07)",
  primary100: "rgba(124, 58, 237, 0.13)",
  primary200: "#5B21B6",          // violet-800
  primary400: "#7C3AED",          // violet-600
  primary500: "#7C3AED",          // violet-600
  primary700: "#F5F3FF",          // violet off-white form section bg
  primary800: "#FFFFFF",          // header background

  // Accent — Amber Gold
  accent500: "#D97706",           // amber-600
  accent600: "#B45309",           // amber-700

  // Semantic
  incomeColor: "#059669",         // emerald-600
  incomeBg: "rgba(5,150,105,0.08)",
  expenseColor: "#DC2626",        // red-600
  expenseBg: "rgba(220,38,38,0.07)",

  // Error
  error50: "rgba(220,38,38,0.07)",
  error500: "#DC2626",

  // Neutral
  gray50: "#F5F3FF",              // subtle violet tint
  gray100: "#FAF5FF",             // main background
  gray500: "#6B7280",             // muted text
  gray600: "#4B5563",             // body text
  gray700: "#374151",             // body text
  gray800: "#111827",             // primary text

  // Functional
  success500: "#059669",
  transfer500: "#D97706",          // amber gold fits well

  // Surfaces
  surface: "#FFFFFF",
  surfaceElevated: "#FFFFFF",
  border: "#EDE9FE",              // violet-100
};

const darkColors = {
  // Primary — Glowing Violet
  primary50: "rgba(139, 92, 246, 0.08)",
  primary100: "rgba(139, 92, 246, 0.16)",
  primary200: "#A78BFA",          // violet-400
  primary400: "#8B5CF6",          // violet-500
  primary500: "#7C3AED",          // violet-600
  primary700: "#1E1B4B",          // deep indigo
  primary800: "#0F172A",          // slate-900

  // Accent — Amber Gold
  accent500: "#F59E0B",           // amber-500
  accent600: "#D97706",           // amber-600

  // Semantic
  incomeColor: "#34D399",         // emerald-400
  incomeBg: "rgba(52,211,153,0.10)",
  expenseColor: "#F87171",        // red-400
  expenseBg: "rgba(248,113,113,0.10)",

  // Error
  error50: "rgba(248,113,113,0.10)",
  error500: "#F87171",

  // Neutral
  gray50: "#A78BFA",              // violet-400
  gray100: "#0F172A",             // main dark background
  gray500: "#9CA3AF",             // muted text
  gray600: "#D1D5DB",             
  gray700: "#E5E7EB",             
  gray800: "#F3F4F6",             // primary text

  // Functional
  success500: "#34D399",
  transfer500: "#F59E0B",          

  // Surfaces
  surface: "#1E293B",             // slate-800
  surfaceElevated: "#334155",     // slate-700
  border: "#312E81",              // indigo-900
};

export const themes = {
  light: { colors: lightColors },
  dark: { colors: darkColors },
};

export const GlobalStyles = { colors: darkColors };
