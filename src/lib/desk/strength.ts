/**
 * Strength picks: the 3 stocks with the biggest 12-month gain, skipping the
 * most recent month ("12-1 momentum"), at most one per sector. Rebalanced
 * weekly: on the first trading day of each week, buy what entered and sell
 * what left.
 *
 * Eligible: $10+ and $100M+ average daily dollar volume. No market filter: in
 * the backtest the SPY 20-day filter hurt this strategy.
 *
 * Backtest (Dec 2022 – Nov 2026, today's universe, next-day trading, 0.1%
 * costs, median of 5 start days): 42%/yr in 2022–2025 (range 38–57%) against
 * SPY's 18.3%, and +70% in 2026 (range 50–89%) against +1%. Worst drop about
 * −52% against SPY's −19%. Today's universe makes this look better than it
 * was, and more so with only 3 stocks.
 */
import { nyDay } from "./calendar";
import type { Bar, StrengthBook, StrengthPick } from "./types";

export const STRENGTH_COUNT = 3;
const MIN_PRICE = 10;
const MIN_DOLLAR_VOL = 100_000_000;
const LOOKBACK = 252;
const SKIP = 21;

const SECTOR_ALIASES: Record<string, string> = {
  "Information Technology": "Technology",
  Finance: "Financials",
  Telecommunications: "Communication Services",
  "Basic Materials": "Materials",
};

export function sectorName(raw: string): string {
  const name = raw.trim();
  return SECTOR_ALIASES[name] ?? (name || "Other");
}

export type StrengthOptions = {
  /** Lowest last close, in the market's currency. */
  minPrice?: number;
  /** Lowest 20-day average daily traded value, in the market's currency. */
  minTurnover?: number;
  /** The exchange's calendar day of a bar. */
  dayOf?: (ms: number) => string;
};

/** `charts` hold completed daily bars only (about a year of them). */
export function rankStrength(
  charts: Array<{ symbol: string; name: string; sector: string; bars: Bar[] }>,
  options: StrengthOptions = {},
): StrengthBook {
  const minPrice = options.minPrice ?? MIN_PRICE;
  const minTurnover = options.minTurnover ?? MIN_DOLLAR_VOL;
  const dayOf = options.dayOf ?? nyDay;
  const scored: StrengthPick[] = [];
  let asOfDay: string | null = null;
  for (const chart of charts) {
    const bars = chart.bars;
    if (bars.length < 230) continue;
    const end = bars.length - 1;
    const close = bars[end]!.c;
    if (close < minPrice) continue;
    const dollarVol = bars.slice(-20).reduce((sum, bar) => sum + bar.c * bar.v, 0) / 20;
    if (dollarVol < minTurnover) continue;
    const from = bars[Math.max(0, end - LOOKBACK)]!.c;
    const skipTo = bars[end - SKIP]!.c;
    if (!(from > 0)) continue;
    const day = dayOf(bars[end]!.t);
    if (!asOfDay || day > asOfDay) asOfDay = day;
    scored.push({
      symbol: chart.symbol,
      name: chart.name,
      sector: sectorName(chart.sector),
      close: Math.round(close * 100) / 100,
      gain12m1Pct: Math.round((skipTo / from - 1) * 1000) / 10,
      gain1mPct: Math.round((close / skipTo - 1) * 1000) / 10,
      dollarVolM: Math.round(dollarVol / 1_000_000),
    });
  }
  // Only names whose last bar is the latest day, so a stale chart cannot rank.
  const fresh = scored.filter((pick) => {
    const chart = charts.find((c) => c.symbol === pick.symbol)!;
    return dayOf(chart.bars[chart.bars.length - 1]!.t) === asOfDay;
  });
  fresh.sort((a, b) => b.gain12m1Pct - a.gain12m1Pct);
  // The strongest stock of each sector, strongest sector leader first.
  const leaders: StrengthPick[] = [];
  for (const pick of fresh) if (!leaders.some((item) => item.sector === pick.sector)) leaders.push(pick);
  return {
    asOfDay,
    picks: leaders.slice(0, STRENGTH_COUNT),
    next: leaders.slice(STRENGTH_COUNT, STRENGTH_COUNT + 3),
    top10: fresh.slice(0, 10),
  };
}
