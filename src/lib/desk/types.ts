export type Stance = "buy" | "wait" | "pass";
export type CapTier = "small" | "mid" | "large";
export type MoveKind = "wide" | "coiled" | "steady";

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

export type FallenSignal = {
  symbol: string;
  name: string;
  close: number;
  /** Shares outstanding times the signal close. */
  marketCap: number;
  /** Close against the highest close of the last year, in percent (negative). */
  offHighPct: number;
  rsi: number;
};

export type FallenRow = {
  symbol: string;
  name: string;
  /** Signal day; the entry is that day's close. */
  day: string;
  entry: number;
  /** Sessions since the signal, up to the hold. */
  sessions: number;
  retPct: number;
  /** SPY and an equal amount in every desk stock over the same days. */
  spyPct: number | null;
  allPct: number | null;
};

export type FallenBook = {
  /** First signal day the tracker counts. */
  start: string;
  holdSessions: number;
  /** Lowest market cap a signal needs. Missing in older snapshots. */
  minCap?: number;
  asOfDay: string | null;
  today: FallenSignal[];
  open: FallenRow[];
  closed: FallenRow[];
  record: {
    count: number;
    avgPct: number;
    upPct: number;
    vsSpyPct: number | null;
    vsAllPct: number | null;
  } | null;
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
  /** Missing in snapshots written before the tracker existed. */
  fallen?: FallenBook;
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
