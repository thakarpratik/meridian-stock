export type Stance = "buy" | "wait" | "pass";
export type CapTier = "small" | "mid" | "large";
export type MoveKind = "wide" | "coiled" | "steady";
export type Travel = "wide" | "coiled" | "hot" | "quiet";

export type Bar = {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
};

export type Plan = {
  symbol: string;
  name: string;
  industry: string;
  price: number;
  changePct: number;
  marketCap: number;
  capTier: CapTier;
  pe: number | null;
  stance: Stance;
  why: string;
  location: string;
  trigger: number | null;
  /** Top of the buy zone, once a day has tagged the average. */
  zoneHigh: number | null;
  invalidation: number;
  target: number | null;
  holdTitle: string;
  holdDetail: string;
  riskPct: number | null;
  rr: number | null;
  /** Room from the live price to the target, in percent. */
  upsidePct: number | null;
  distancePct: number | null;
  rsi: number;
  trend: "up" | "mixed" | "down";
  sma20: number;
  sma50: number;
  sma200: number;
  atrPct: number;
  move: MoveKind;
  moveNote: string;
  spark: { t: number; c: number }[];
  /** Set when a chart buy was checked against the week's headlines. */
  newsNote?: string | null;
  newsBlock?: boolean;
};

export type DayTrade = {
  symbol: string;
  name: string;
  price: number;
  changePct: number;
  stance: Stance;
  why: string;
  location: string;
  trigger: number | null;
  invalidation: number | null;
  target: number | null;
  flatTitle: string;
  flatDetail: string;
  vwap: number;
  orHigh: number | null;
  orLow: number | null;
  rvol: number;
  travel: Travel;
  typicalPct: number | null;
  riskPct: number | null;
  rr: number | null;
  rangeReady: boolean;
  spark: { t: number; c: number }[];
  /** The first completed 5-minute bar where the buy fired today. Its levels stay fixed. */
  fired: {
    /** ET clock, e.g. "10:35". */
    at: string;
    entry: number;
    /** Highest price still worth buying. */
    buyTop: number;
    /** "stop" once a 5-minute low traded through the stop. There is no target. */
    outcome: "live" | "stop";
    outcomeAt: string | null;
    /** Best high since the signal, in percent from the entry (before 15:50). */
    highPct: number;
    /** Latest price from the entry, in percent; the stop's loss once stopped. */
    nowPct: number;
  } | null;
};

export type DayBook = {
  asOf: string;
  sessionNote: string;
  summary: string;
  trades: DayTrade[];
};

export type Reject = {
  symbol: string;
  name: string;
  reason: string;
};

export type DipSignal = {
  symbol: string;
  name: string;
  close: number;
  rsi2: number;
  /** Change over the last two sessions, in percent. */
  drop2Pct: number;
  dollarVolM: number;
};

export type DipBook = {
  /** SPY closed at or above its 20-day. */
  allowed: boolean;
  line: string;
  /** The close the signals are from, and the days to buy and sell. */
  signalDay: string | null;
  buyDay: string | null;
  sellDay: string | null;
  /** Deepest dip first. Shown even when not allowed. */
  signals: DipSignal[];
};

export type StrengthPick = {
  symbol: string;
  name: string;
  sector: string;
  close: number;
  /** Gain from a year ago to a month ago, in percent: the ranking score. */
  gain12m1Pct: number;
  /** Gain over the last month, in percent. Not part of the score. */
  gain1mPct: number;
  dollarVolM: number;
};

export type StrengthBook = {
  /** The close the ranking is from. */
  asOfDay: string | null;
  /** The 3 to hold: the strongest stock of each of the 3 strongest-led sectors. */
  picks: StrengthPick[];
  /** The next sector leaders, closest to entering. */
  next: StrengthPick[];
  /** The plain top 10 by the same score, any sector, for reference. */
  top10: StrengthPick[];
};

export type Desk = {
  dips: DipBook;
  strength: StrengthBook;
  asOf: string;
  sessionLabel: string;
  summary: string;
  tape: {
    price: number;
    changePct: number;
    above200: boolean;
    /** False while SPY is under its 20-day or down 1.5%+ on the day: no new buys. */
    buysAllowed: boolean;
    line: string;
  };
  scanned: number;
  charted: number;
  removed: number;
  qualified: string[];
  plans: Plan[];
  rejected: Reject[];
};
