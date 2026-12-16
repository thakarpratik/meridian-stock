/**
 * Fallen stocks, a paper tracker. Not a buy signal.
 *
 * Signal, on a completed daily close: the close is at least 50% under its
 * highest close of the last year, and RSI(14) is 40 or lower. At most one
 * signal per stock every 10 sessions.
 *
 * Every signal from FALLEN_START on is followed for 20 sessions, from the
 * signal close to the close 20 sessions later, against SPY and against an equal
 * amount in every stock on the desk over the same days. Nothing is stored: the
 * record is rebuilt from the daily bars on each read, so it only holds signals
 * the rule could have seen on the day.
 *
 * Backtest (5 years, today's stock list, 1,388 signals): up after 20 days 57%
 * of the time against 52% for a random day, average +4.3% against +1.1%. But
 * +5% came before -5% only 54% of the time against 53%, and 18% fell another
 * 10%+. Today's list leaves out the fallen stocks that kept falling and were
 * delisted, so the backtest flatters this rule. That is why it is tracked here
 * before anyone trades it.
 */
import { nyDay } from "./calendar";
import type { Bar, FallenBook, FallenRow, FallenSignal } from "./types";

/** First signal day the tracker counts. */
export const FALLEN_START = "2026-12-14";
const MAX_FRACTION_OF_HIGH = 0.5;
const RSI_MAX = 40;
export const FALLEN_HOLD = 20;
const GAP_SESSIONS = 10;
const YEAR = 252;
/** Bars needed before a signal counts, so the "1-year high" covers most of a year. */
const MIN_HISTORY = 200;

function rsiSeries(closes: number[], period = 14): Array<number | null> {
  const out: Array<number | null> = closes.map(() => null);
  if (closes.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    gain += Math.max(diff, 0) / period;
    loss += Math.max(-diff, 0) / period;
  }
  const value = () => (loss === 0 ? 100 : 100 - 100 / (1 + gain / loss));
  out[period] = value();
  for (let i = period + 1; i < closes.length; i++) {
    const diff = closes[i]! - closes[i - 1]!;
    gain = (gain * (period - 1) + Math.max(diff, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-diff, 0)) / period;
    out[i] = value();
  }
  return out;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

type Indexed = { symbol: string; name: string; bars: Bar[]; closeByDay: Map<string, number> };

/** `charts` hold completed daily bars only (about a year of them). */
/** `start` is only overridden by checks; the desk always uses FALLEN_START. */
export function trackFallen(
  charts: Array<{ symbol: string; name: string; bars: Bar[] }>,
  spyBars: Bar[],
  start = FALLEN_START,
): FallenBook {
  const indexed: Indexed[] = charts.map((chart) => ({
    ...chart,
    closeByDay: new Map(chart.bars.map((bar) => [nyDay(bar.t), bar.c])),
  }));
  const spyByDay = new Map(spyBars.map((bar) => [nyDay(bar.t), bar.c]));
  const asOfDay = spyBars.length ? nyDay(spyBars[spyBars.length - 1]!.t) : null;

  // Equal-weight return of every stock on the desk between two days, cached per pair.
  const allCache = new Map<string, number | null>();
  const allReturn = (from: string, to: string): number | null => {
    const key = `${from}|${to}`;
    if (allCache.has(key)) return allCache.get(key)!;
    let sum = 0;
    let n = 0;
    for (const chart of indexed) {
      const a = chart.closeByDay.get(from);
      const b = chart.closeByDay.get(to);
      if (a && b) {
        sum += b / a - 1;
        n += 1;
      }
    }
    const result = n ? (sum / n) * 100 : null;
    allCache.set(key, result);
    return result;
  };
  const spyReturn = (from: string, to: string): number | null => {
    const a = spyByDay.get(from);
    const b = spyByDay.get(to);
    return a && b ? (b / a - 1) * 100 : null;
  };

  const today: FallenSignal[] = [];
  const open: FallenRow[] = [];
  const closed: FallenRow[] = [];

  for (const chart of indexed) {
    const bars = chart.bars;
    if (bars.length < MIN_HISTORY + 1) continue;
    const closes = bars.map((bar) => bar.c);
    const rsi = rsiSeries(closes);
    const end = bars.length - 1;
    let last = -Infinity;
    for (let i = MIN_HISTORY; i <= end; i++) {
      const r = rsi[i];
      if (r == null || r > RSI_MAX) continue;
      let high = 0;
      for (let k = Math.max(0, i - YEAR + 1); k <= i; k++) high = Math.max(high, closes[k]!);
      const close = closes[i]!;
      if (close > high * MAX_FRACTION_OF_HIGH) continue;
      if (i - last < GAP_SESSIONS) continue;
      last = i;
      const day = nyDay(bars[i]!.t);
      if (day < start) continue;
      if (i === end && day === asOfDay) {
        today.push({
          symbol: chart.symbol,
          name: chart.name,
          close: round2(close),
          offHighPct: round1((close / high - 1) * 100),
          rsi: round1(r),
        });
      }
      const exit = Math.min(i + FALLEN_HOLD, end);
      if (exit === i) continue;
      const exitDay = nyDay(bars[exit]!.t);
      const spy = spyReturn(day, exitDay);
      const all = allReturn(day, exitDay);
      const row: FallenRow = {
        symbol: chart.symbol,
        name: chart.name,
        day,
        entry: round2(close),
        sessions: exit - i,
        retPct: round1((closes[exit]! / close - 1) * 100),
        spyPct: spy == null ? null : round1(spy),
        allPct: all == null ? null : round1(all),
      };
      (exit - i >= FALLEN_HOLD ? closed : open).push(row);
    }
  }

  today.sort((a, b) => a.offHighPct - b.offHighPct);
  open.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.symbol.localeCompare(b.symbol)));
  closed.sort((a, b) => (a.day < b.day ? 1 : a.day > b.day ? -1 : a.symbol.localeCompare(b.symbol)));

  const mean = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;
  const vsSpy = closed.filter((row) => row.spyPct != null).map((row) => row.retPct - row.spyPct!);
  const vsAll = closed.filter((row) => row.allPct != null).map((row) => row.retPct - row.allPct!);
  const record = closed.length
    ? {
        count: closed.length,
        avgPct: round1(mean(closed.map((row) => row.retPct))),
        upPct: Math.round((closed.filter((row) => row.retPct > 0).length / closed.length) * 100),
        vsSpyPct: vsSpy.length ? round1(mean(vsSpy)) : null,
        vsAllPct: vsAll.length ? round1(mean(vsAll)) : null,
      }
    : null;

  return { start, holdSessions: FALLEN_HOLD, asOfDay, today, open, closed, record };
}
