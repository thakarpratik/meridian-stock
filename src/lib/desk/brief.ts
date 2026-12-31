/**
 * The DipBrief feed: one JSON document with the day's big-name movers, the
 * headline behind each, the strength ranking and the dip signals. The reel
 * builder and the website read every number from here, never from a model.
 */
import { mapPool } from "./build";
import { isSession, nyDay, nyMinutes } from "./calendar";
import { latestHeadline, type Headline } from "./news";
import type { Desk, DropRow } from "./types";

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
const LIST_SIZE = 8;
/** An extended-hours price older than this is stale and left out. */
const EXT_MAX_AGE_MS = 45 * 60 * 1000;
/** Extended-hours moves smaller than this (percent) are noise. */
const EXT_MIN_MOVE = 0.5;

export type Phase = "premarket" | "open" | "afterhours" | "closed";

export type BriefStock = DropRow & {
  /** Move in pre-market or after-hours trading vs. the last regular close, in percent. */
  extPct: number | null;
  extPrice: number | null;
  headline: Headline | null;
};

export type Brief = {
  version: 1;
  asOf: string;
  /** New York calendar day of `asOf`. */
  day: string;
  phase: Phase;
  /** True when `day` is a trading day. */
  tradingDay: boolean;
  tape: Desk["tape"];
  lists: {
    /** Biggest fallers in the last regular session (today while open or after the close, else the previous session). */
    drops: BriefStock[];
    gainers: BriefStock[];
    /** Furthest under their 52-week high. */
    offHigh: BriefStock[];
    /** Worst 5 sessions. */
    weekDrops: BriefStock[];
    /** Pre-market or after-hours movers; empty outside those hours. */
    extDown: BriefStock[];
    extUp: BriefStock[];
  };
  strength: Desk["strength"];
  dips: Desk["dips"];
  /** Companies on the big-name list. */
  universe: number;
  disclaimer: string;
};

export const DISCLAIMER =
  "DipBrief publishes general market research and data for education. It is not investment advice or a recommendation to buy or sell any security. Do your own research.";

export function phaseAt(now: Date): Phase {
  if (!isSession(nyDay(now))) return "closed";
  const mins = nyMinutes(now);
  if (mins >= 4 * 60 && mins < 9 * 60 + 30) return "premarket";
  if (mins >= 9 * 60 + 30 && mins < 16 * 60) return "open";
  if (mins >= 16 * 60 && mins < 20 * 60) return "afterhours";
  return "closed";
}

let cache: { at: number; brief: Brief } | null = null;
const TTL_MS = 5 * 60 * 1000;

export async function getBrief(desk: Desk, now = new Date()): Promise<Brief> {
  if (cache && now.getTime() - cache.at < TTL_MS && cache.brief.asOf >= desk.asOf) return cache.brief;
  const brief = await buildBrief(desk, now);
  cache = { at: now.getTime(), brief };
  return brief;
}

export async function buildBrief(desk: Desk, now = new Date()): Promise<Brief> {
  const phase = phaseAt(now);
  const rows = desk.drops?.rows ?? [];
  const top = (key: keyof Pick<DropRow, "dayPct" | "weekPct" | "offHighPct">, dir: 1 | -1) =>
    [...rows].sort((a, b) => dir * (a[key] - b[key])).slice(0, LIST_SIZE);

  const drops = top("dayPct", 1);
  const gainers = top("dayPct", -1);
  const offHigh = top("offHighPct", 1);
  const weekDrops = top("weekPct", 1);

  const ext = new Map<string, { price: number; pct: number }>();
  if (phase === "premarket" || phase === "afterhours") {
    const reads = await mapPool(rows, 10, async (row) => ({ symbol: row.symbol, quote: await fetchExtended(row.symbol, now) }));
    for (const { symbol, quote } of reads) if (quote) ext.set(symbol, quote);
  }
  const extRows = rows.filter((row) => Math.abs(ext.get(row.symbol)?.pct ?? 0) >= EXT_MIN_MOVE);
  const extDown = extRows
    .filter((row) => ext.get(row.symbol)!.pct < 0)
    .sort((a, b) => ext.get(a.symbol)!.pct - ext.get(b.symbol)!.pct)
    .slice(0, LIST_SIZE);
  const extUp = extRows
    .filter((row) => ext.get(row.symbol)!.pct > 0)
    .sort((a, b) => ext.get(b.symbol)!.pct - ext.get(a.symbol)!.pct)
    .slice(0, LIST_SIZE);

  const wanted = new Map<string, DropRow>();
  for (const row of [...drops, ...gainers, ...extDown, ...extUp, ...offHigh.slice(0, 5), ...weekDrops.slice(0, 5)]) {
    wanted.set(row.symbol, row);
  }
  const headlines = new Map<string, Headline | null>();
  await mapPool([...wanted.values()], 6, async (row) => {
    headlines.set(row.symbol, await latestHeadline(row.symbol, row.name, now));
  });

  const dress = (row: DropRow): BriefStock => {
    const quote = ext.get(row.symbol);
    return {
      ...row,
      extPct: quote ? Math.round(quote.pct * 10) / 10 : null,
      extPrice: quote ? Math.round(quote.price * 100) / 100 : null,
      headline: headlines.get(row.symbol) ?? null,
    };
  };

  return {
    version: 1,
    asOf: now.toISOString(),
    day: nyDay(now),
    phase,
    tradingDay: isSession(nyDay(now)),
    tape: desk.tape,
    lists: {
      drops: drops.map(dress),
      gainers: gainers.map(dress),
      offHigh: offHigh.map(dress),
      weekDrops: weekDrops.map(dress),
      extDown: extDown.map(dress),
      extUp: extUp.map(dress),
    },
    strength: desk.strength,
    dips: desk.dips,
    universe: rows.length,
    disclaimer: DISCLAIMER,
  };
}

/** The latest pre-market or after-hours trade vs. the last regular close. */
async function fetchExtended(symbol: string, now: Date): Promise<{ price: number; pct: number } | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(symbol)}?range=1d&interval=5m&includePrePost=true`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      headers: { Accept: "application/json", "User-Agent": UA },
      signal: controller.signal,
    });
    if (!response.ok) return null;
    const json = (await response.json()) as {
      chart?: {
        result?: Array<{
          timestamp?: number[];
          indicators?: { quote?: Array<{ close?: Array<number | null> }> };
          meta?: { regularMarketPrice?: number };
        }>;
      };
    };
    const result = json.chart?.result?.[0];
    const base = result?.meta?.regularMarketPrice;
    const times = result?.timestamp ?? [];
    const closes = result?.indicators?.quote?.[0]?.close ?? [];
    if (!base || base <= 0) return null;
    for (let i = times.length - 1; i >= 0; i -= 1) {
      const close = closes[i];
      if (close == null || close <= 0) continue;
      const at = times[i]! * 1000;
      if (now.getTime() - at > EXT_MAX_AGE_MS) return null;
      const mins = nyMinutes(new Date(at));
      if (mins >= 9 * 60 + 30 && mins < 16 * 60) return null;
      return { price: close, pct: (close / base - 1) * 100 };
    }
    return null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
