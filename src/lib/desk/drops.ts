/**
 * Biggest drops among big names: companies worth $50 billion or more, with how
 * far each has fallen today, over 5 sessions, over a month, and from its
 * 52-week high. A list to look through, not a buy signal.
 */
import type { Bar, DropBook, DropRow } from "./types";

export const DROP_MIN_CAP = 50_000_000_000;
const MIN_PRICE = 10;
/** Daily closes kept for a small chart: about 3 months. */
const SPARK_DAYS = 63;

export type DropInput = {
  symbol: string;
  name: string;
  sector: string;
  /** Live price during the session, else the last close. */
  price: number;
  changePct: number;
  fiftyTwoWeekHigh: number;
  marketCap: number;
  /** Completed daily bars only. */
  bars: Bar[];
};

const round1 = (n: number) => Math.round(n * 10) / 10;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * `sessionOpen`: the price is live and today's bar is not in `bars`, so the
 * close 5 sessions back is 5 bars from the end. After the close, today's bar is
 * the last one and the base moves back by one.
 */
export function rankDrops(inputs: DropInput[], sessionOpen: boolean, asOf: string): DropBook {
  const back = (bars: Bar[], sessions: number) => bars[bars.length - (sessionOpen ? sessions : sessions + 1)];
  const rows: DropRow[] = [];
  for (const input of inputs) {
    if (input.marketCap < DROP_MIN_CAP || input.price < MIN_PRICE) continue;
    const week = back(input.bars, 5);
    const month = back(input.bars, 21);
    if (!week || !month) continue;
    const high = Math.max(input.fiftyTwoWeekHigh, input.price);
    rows.push({
      symbol: input.symbol,
      name: input.name,
      sector: input.sector,
      price: round2(input.price),
      marketCap: Math.round(input.marketCap),
      dayPct: round1(input.changePct),
      weekPct: round1((input.price / week.c - 1) * 100),
      monthPct: round1((input.price / month.c - 1) * 100),
      offHighPct: round1((input.price / high - 1) * 100),
      spark: [...input.bars.slice(sessionOpen ? -SPARK_DAYS + 1 : -SPARK_DAYS).map((bar) => round2(bar.c)), ...(sessionOpen ? [round2(input.price)] : [])],
    });
  }
  return { asOf, minCap: DROP_MIN_CAP, rows };
}
