import { useContext, useMemo, useLayoutEffect } from "react";
import { View, Text, StyleSheet, ScrollView, Dimensions } from "react-native";
import Svg, { Path, Line, Circle, Text as SvgText } from "react-native-svg";
import { useTranslation } from "react-i18next";
import { useTheme } from "../store/theme-context";
import { AppContext } from "../store/app-context";
import { computeMonthlyNetWorthSeries } from "../utils/netWorthSeries";
import { CURRENCY_SYMBOLS } from "../utils/currency";
import { amountFromEgp, amountInEgp, resolveDisplayCurrency } from "../utils/money";

const W = Dimensions.get("window").width - 40;
const H = 200;
const PAD = { l: 44, r: 12, t: 16, b: 28 };

export default function NetWorthHistory({ navigation }) {
  const { transactions, accounts, exchangeRate, getAccountBalance } = useContext(AppContext);
  const { theme } = useTheme();
  const colors = theme.colors;
  const { t } = useTranslation();
  const s = getStyles(colors);

  useLayoutEffect(() => {
    navigation.setOptions({ title: t("netWorth.title") });
  }, [navigation, t]);

  const displayCurrency = resolveDisplayCurrency(accounts, exchangeRate);
  const sym = CURRENCY_SYMBOLS[displayCurrency] || displayCurrency;
  const shown = (egp) => amountFromEgp(egp, displayCurrency, exchangeRate) ?? 0;

  const points = useMemo(
    () =>
      computeMonthlyNetWorthSeries(accounts, transactions, exchangeRate, 12).map((point) => ({
        ...point,
        value: shown(point.value),
      })),
    [accounts, transactions, exchangeRate, displayCurrency]
  );

  const currentTotal = useMemo(() => {
    return accounts.reduce((sum, acc) => {
      const converted = amountInEgp(getAccountBalance(acc.id), acc.currency || "EGP", exchangeRate);
      return converted == null ? sum : sum + converted;
    }, 0);
  }, [accounts, getAccountBalance, exchangeRate]);

  const { pathD, maxV, minV } = useMemo(() => {
    if (!points.length) {
      return { pathD: "", maxV: 0, minV: 0 };
    }
    const vals = points.map((p) => p.value);
    const max = Math.max(...vals, 1);
    const min = Math.min(...vals, 0);
    const range = max - min || 1;
    const plotW = W - PAD.l - PAD.r;
    const plotH = H - PAD.t - PAD.b;
    const n = points.length;
    const d = points
      .map((p, i) => {
        const x = PAD.l + (plotW * i) / Math.max(n - 1, 1);
        const y = PAD.t + plotH - ((p.value - min) / range) * plotH;
        return `${i === 0 ? "M" : "L"}${x},${y}`;
      })
      .join(" ");
    return { pathD: d, maxV: max, minV: min };
  }, [points]);

  return (
    <ScrollView style={s.scroll} contentContainerStyle={s.container}>
      <Text style={s.subtitle}>{t("netWorth.subtitle")}</Text>

      <View style={s.card}>
        <Text style={s.currentLabel}>{t("netWorth.current")}</Text>
        <Text style={s.currentVal}>
          {shown(currentTotal).toFixed(2)} {sym}
        </Text>
      </View>

      {points.length > 0 && pathD ? (
        <View style={s.chartCard}>
          <Svg width={W} height={H}>
            <Line
              x1={PAD.l}
              y1={PAD.t}
              x2={PAD.l}
              y2={H - PAD.b}
              stroke={colors.border}
              strokeWidth={1}
            />
            <Line
              x1={PAD.l}
              y1={H - PAD.b}
              x2={W - PAD.r}
              y2={H - PAD.b}
              stroke={colors.border}
              strokeWidth={1}
            />
            <Path
              d={pathD}
              stroke={colors.primary400}
              strokeWidth={2}
              fill="none"
            />
            {points.map((p, i) => {
              const plotW = W - PAD.l - PAD.r;
              const plotH = H - PAD.t - PAD.b;
              const range = maxV - minV || 1;
              const x = PAD.l + (plotW * i) / Math.max(points.length - 1, 1);
              const y =
                PAD.t + plotH - ((p.value - minV) / range) * plotH;
              return (
                <Circle key={p.key} cx={x} cy={y} r={4} fill={colors.primary400} />
              );
            })}
            <SvgText
              x={PAD.l}
              y={14}
              fontSize={10}
              fill={colors.gray500}
            >
              {maxV.toFixed(0)}
            </SvgText>
          </Svg>
        </View>
      ) : (
        <View style={s.empty}>
          <Text style={s.emptyText}>{t("netWorth.empty")}</Text>
        </View>
      )}

      <Text style={s.footnote}>{t("netWorth.footnote")}</Text>
    </ScrollView>
  );
}

const getStyles = (colors) =>
  StyleSheet.create({
    scroll: { flex: 1, backgroundColor: colors.gray100 },
    container: { padding: 20, paddingBottom: 100 },
    subtitle: {
      fontSize: 14,
      color: colors.gray500,
      marginBottom: 16,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      padding: 18,
      borderWidth: 1,
      borderColor: colors.border,
      marginBottom: 16,
    },
    currentLabel: { fontSize: 13, color: colors.gray500, marginBottom: 4 },
    currentVal: { fontSize: 26, fontWeight: "800", color: colors.primary400 },
    chartCard: {
      backgroundColor: colors.surface,
      borderRadius: 18,
      paddingVertical: 8,
      alignItems: "center",
      borderWidth: 1,
      borderColor: colors.border,
    },
    empty: { padding: 24, alignItems: "center" },
    emptyText: { color: colors.gray500 },
    footnote: { fontSize: 12, color: colors.gray500, marginTop: 12, lineHeight: 18 },
  });
