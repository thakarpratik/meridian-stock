/**
 * India strength picks: the same 12-1 month ranking as the US desk, on the
 * Nifty 200 (NSE), priced in rupees. App only, no phone alerts.
 *
 * Eligible: Rs 50+ and Rs 25 crore+ average daily traded value.
 *
 * Backtest (Dec 2022 – Dec 2026, today's Nifty 200, weekly rebalance at the
 * next open, 0.15% costs a side, median of 5 start days): top 3 one per sector
 * 24% a year with a worst drop of −58%; simply holding every eligible stock
 * equally made 22% with −20%. Top 10 any sector made 37% with −30%. The Nifty
 * 50 index made 8.4% (no dividends). Today's list flatters every one of these.
 */
import { fetchChart, mapPool } from "./build";
import { INDIA_BOOK } from "./india-universe";
import { rankStrength } from "./strength";
import type { Bar, StrengthBook } from "./types";

const TTL_MS = 30 * 60 * 1000;
const IST_FORMAT = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export type IndiaBook = {
  asOf: string;
  scanned: number;
  priced: number;
  strength: StrengthBook;
  nifty: { price: number; changePct: number } | null;
};

function istClock(ms: number): { day: string; mins: number } {
  const text = IST_FORMAT.format(new Date(ms));
  return { day: text.slice(0, 10), mins: Number(text.slice(12, 14)) * 60 + Number(text.slice(15, 17)) };
}

export function istDay(ms: number): string {
  return istClock(ms).day;
}

/** Drop today's bar while the NSE session (to 15:30 IST) is still running. */
function completedIndiaBars(bars: Bar[], now: Date): Bar[] {
  if (bars.length < 2) return bars;
  const today = istClock(now.getTime());
  const last = istClock(bars[bars.length - 1]!.t);
  if (last.day === today.day && today.mins < 15 * 60 + 30) return bars.slice(0, -1);
  return bars;
}

let cache: { at: number; book: IndiaBook } | null = null;
let inflight: Promise<IndiaBook> | null = null;

async function buildIndiaBook(): Promise<IndiaBook> {
  const now = new Date();
  const [charts, nifty] = await Promise.all([
    mapPool([...INDIA_BOOK], 14, async (entry) => ({ entry, chart: await fetchChart(`${entry.symbol}.NS`) })),
    fetchChart("^NSEI"),
  ]);
  const ready = charts
    .filter((item) => item.chart != null)
    .map((item) => ({
      symbol: item.entry.symbol,
      name: item.entry.name,
      sector: item.entry.sector,
      bars: completedIndiaBars(item.chart!.bars, now),
    }));
  if (ready.length < 150) throw new Error("Not enough NSE prices to rank. Try again in a minute.");
  return {
    asOf: now.toISOString(),
    scanned: INDIA_BOOK.length,
    priced: ready.length,
    strength: rankStrength(ready, { minPrice: 50, minTurnover: 25e7, dayOf: istDay }),
    nifty: nifty ? { price: nifty.price, changePct: nifty.changePct } : null,
  };
}

export async function getIndiaBook(force: boolean): Promise<IndiaBook> {
  if (!force && cache && Date.now() - cache.at < TTL_MS) return cache.book;
  if (inflight) return inflight;
  inflight = buildIndiaBook()
    .then((book) => {
      cache = { at: Date.now(), book };
      return book;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}
