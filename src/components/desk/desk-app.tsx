import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Bookmark, RefreshCw, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { PriceChart } from "@/components/desk/price-chart";
import { cn } from "@/lib/cn";
import { compactCap, money, moveLabel, positionCall, signedPct, stanceLabel, tierLabel } from "@/lib/desk/format";
import { loadDesk } from "@/lib/desk/load";
import { shortDay } from "@/lib/desk/calendar";
import type { Desk, DipBook, FallenBook, FallenRow, Plan, Stance, StrengthBook, StrengthPick } from "@/lib/desk/types";

const FILTERS = [
  { id: "picks", label: "Top 5" },
  { id: "movers", label: "Can move" },
  { id: "actionable", label: "Buy & wait" },
  { id: "buy", label: "Buy" },
  { id: "wait", label: "Wait" },
  { id: "pass", label: "Pass" },
  { id: "hold", label: "Holding" },
  { id: "all", label: "All" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

const SIZES = [
  { id: "any", label: "All sizes" },
  { id: "small", label: "Small-cap" },
  { id: "mid", label: "Mid-cap" },
  { id: "large", label: "Large-cap" },
] as const;

type SizeId = (typeof SIZES)[number]["id"];

const HOLDS_KEY = "meridian-holds";
/** Left by the removed day-trade view; cleared on load. */
const OLD_DAY_KEY = "meridian-day-in";
const PICK_COUNT = 5;

export function DeskApp({ initial }: { initial: Desk }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["desk"],
    queryFn: () => loadDesk({ data: { force: false } }),
    initialData: initial,
    staleTime: 60_000,
  });
  const desk = query.data;
  const [filter, setFilter] = useState<FilterId>("picks");
  const [size, setSize] = useState<SizeId>("any");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [holds, setHolds] = useState<string[]>([]);
  const [holdsReady, setHoldsReady] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState<string | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HOLDS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setHolds(parsed.filter((item): item is string => typeof item === "string"));
        }
      }
      localStorage.removeItem(OLD_DAY_KEY);
    } catch {
      /* ignore broken local storage */
    }
    setHoldsReady(true);
  }, []);

  useEffect(() => {
    if (!holdsReady) return;
    localStorage.setItem(HOLDS_KEY, JSON.stringify(holds));
  }, [holds, holdsReady]);

  const holdSet = useMemo(() => new Set(holds), [holds]);

  const visible = useMemo(() => {
    const queryText = q.trim().toLowerCase();
    const matched = desk.plans.filter((plan) => {
      if (filter === "buy" && plan.stance !== "buy") return false;
      if (filter === "wait" && plan.stance !== "wait") return false;
      if (filter === "pass" && plan.stance !== "pass") return false;
      if (filter === "actionable" && plan.stance === "pass") return false;
      if (filter === "hold" && !holdSet.has(plan.symbol)) return false;
      if (filter === "movers" && plan.move === "steady") return false;
      if (size === "small" && plan.capTier !== "small") return false;
      if (size === "mid" && plan.capTier !== "mid") return false;
      if (size === "large" && plan.capTier !== "large") return false;
      if (!queryText) return true;
      return (
        plan.symbol.toLowerCase().includes(queryText) ||
        plan.name.toLowerCase().includes(queryText) ||
        plan.industry.toLowerCase().includes(queryText)
      );
    });
    if (filter === "picks") return rankSwingPicks(matched);
    if (filter !== "movers") return matched;
    const rank = { buy: 0, wait: 1, pass: 2 };
    return [...matched].sort((a, b) => rank[a.stance] - rank[b.stance] || b.atrPct - a.atrPct);
  }, [desk.plans, filter, q, holdSet, size]);

  const lookup = lookupMiss(desk, q);

  async function refresh() {
    setRefreshing(true);
    setRefreshError(null);
    try {
      const next = await loadDesk({ data: { force: true } });
      queryClient.setQueryData(["desk"], next);
    } catch (error) {
      setRefreshError(error instanceof Error ? error.message : "Refresh failed.");
    } finally {
      setRefreshing(false);
    }
  }

  function toggleHold(symbol: string) {
    setHolds((current) =>
      current.includes(symbol) ? current.filter((item) => item !== symbol) : [...current, symbol],
    );
  }

  const counts = {
    buy: visible.filter((plan) => plan.stance === "buy").length,
    wait: visible.filter((plan) => plan.stance === "wait").length,
    pass: visible.filter((plan) => plan.stance === "pass").length,
  };
  const moverCount = desk.plans.filter((plan) => plan.move !== "steady").length;

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-6 border-b border-border pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">
              Small to large-cap desk
            </p>
            <h1 className="mt-1 text-3xl leading-none text-foreground">Meridian</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              {filter === "picks"
                ? "Five names that can turn. The buy is not the moving average. A day has to tag the 20-day, and you buy only through that day's high. A headline can still veto it."
                : "A buy is a turn, not a dip. Price has to tag the 20-day, then trade back through that day's high. Quiet names are not buys. Penny stocks and parabolic spikes stay out."}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-11 rounded-sm bg-card p-1 ring-1 ring-border">
              <span
                aria-current="page"
                className="inline-flex h-9 items-center rounded-sm bg-accent px-3 text-sm font-medium text-accent-foreground"
              >
                US
              </span>
              <Link
                to="/india"
                className="inline-flex h-9 items-center rounded-sm px-3 text-sm font-medium text-foreground"
              >
                India
              </Link>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="inline-flex h-11 items-center gap-2 rounded-sm border border-border bg-card px-3 text-sm font-medium text-foreground transition-opacity duration-150 ease-out hover:opacity-80 disabled:opacity-50"
            >
              <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden="true" />
              {refreshing ? "Reading tape" : "Refresh"}
            </button>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-[1.4fr_1fr]">
          <div>
            <p className="text-sm text-muted-foreground">{desk.sessionLabel}</p>
            <p className="mt-1 font-display text-xl leading-snug text-foreground">
              {filter === "picks" ? pickHeadline(visible.length) : desk.summary}
            </p>
            <p className="mt-2 text-sm text-foreground">
              {desk.tape.line}
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              {filter === "picks"
                ? "Same five all session. Buy only through the turn high, not on the average. A headline can still keep it a wait."
                : `${moverCount} names can move. Quiet stocks are off Can move until you pick All.`}
            </p>
          </div>
          <dl className="grid grid-cols-3 gap-2">
            <Count label="Buy" value={counts.buy} tone="up" />
            <Count label="Wait" value={counts.wait} tone="ink" />
            <Count label="Pass" value={counts.pass} tone="down" />
          </dl>
        </div>
        {refreshError ? <p className="text-sm text-down">{refreshError}</p> : null}
      </header>

      <div className="sticky top-0 z-10 -mx-4 mt-4 border-b border-border bg-background/95 px-4 py-3 backdrop-blur-sm sm:-mx-6 sm:px-6">
        <div className="flex gap-2 overflow-x-auto pb-2">
          {FILTERS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={filter === item.id}
              onClick={() => setFilter(item.id)}
              className={cn(
                "h-10 shrink-0 rounded-full px-3 text-sm font-medium transition-colors duration-150 ease-out",
                filter === item.id
                  ? "bg-accent text-accent-foreground"
                  : "bg-card text-foreground ring-1 ring-border",
              )}
            >
              {item.label}
              {item.id === "hold" && holds.length > 0 ? ` ${holds.length}` : ""}
            </button>
          ))}
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-2">
          {SIZES.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={size === item.id}
              onClick={() => setSize(item.id)}
              className={cn(
                "h-10 shrink-0 rounded-full px-3 text-sm font-medium transition-colors duration-150 ease-out",
                size === item.id
                  ? "bg-foreground text-background"
                  : "text-muted-foreground ring-1 ring-border",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <label className="relative mt-1 block">
          <span className="sr-only">Search ticker or company</span>
          <Search
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            value={q}
            onChange={(event) => setQ(event.target.value)}
            placeholder="Search ticker, company, or industry"
            className="h-11 w-full rounded-sm border border-border bg-card pr-3 pl-9 text-sm text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
          />
        </label>
      </div>

      <section className="mt-4 flex flex-col gap-3" aria-label="Decisions">
        <>
            {desk.strength ? <StrengthPanel book={desk.strength} /> : null}
            {desk.dips ? <DipPanel dips={desk.dips} /> : null}
            {desk.fallen ? <FallenPanel book={desk.fallen} /> : null}
            {visible.length === 0 ? (
              <Empty filter={filter} lookup={lookup} query={q} />
            ) : (
              visible.map((plan, index) => (
                <PlanCard
                  key={plan.symbol}
                  plan={plan}
                  holding={holdSet.has(plan.symbol)}
                  expanded={open === plan.symbol}
                  rank={filter === "picks" ? index + 1 : undefined}
                  onToggle={() => setOpen((current) => (current === plan.symbol ? null : plan.symbol))}
                  onHold={() => toggleHold(plan.symbol)}
                />
              ))
            )}
        </>
      </section>

      <footer className="mt-10 border-t border-border pt-5 text-sm text-muted-foreground">
        <p>
          The book is {desk.scanned} liquid US names, from small-cap through large-cap. The screen opens on
          five names that can turn. A daily low has to tag the 20-day, and the buy is a trade back through
          that day's high, not the average. {desk.charted} priced today. {desk.qualified.length} still clear
          $300 million and $10. {desk.removed} were removed for size, a penny past, thin dollar volume, a
          parabolic spike, or a missing chart. A buy also needs a typical day of at least 3.5% or a coil,
          a target of at least 1.8, and a clear headline. Do not buy the dip.
        </p>
        <p className="mt-3">
          Meridian is a mechanical checklist, not a broker and not advice. Prices gap through
          invalidation. You can lose money. Nothing here is an instruction to buy or sell in your
          account.
        </p>
        <p className="mt-3 text-xs">
          Prices from Yahoo Finance daily bars. Market cap is the live price times shares
          outstanding (snapshot 7 Oct 2026). Small-cap is $300 million–$2 billion. Mid-cap is $2–10
          billion. A name drops off under $300 million, under $10, or after a penny print in the past
          year. Read at {new Date(desk.asOf).toLocaleString("en-US", { timeZone: "America/New_York" })} ET.
          The desk caches for ten minutes.
        </p>
      </footer>
    </div>
  );
}

function Count({
  label,
  value,
  tone,
}: {
  label: string;
  value: number;
  tone: "up" | "down" | "ink";
}) {
  return (
    <div className="rounded-md bg-card px-3 py-3 ring-1 ring-border">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 font-display text-2xl leading-none tabular-nums",
          tone === "up" && "text-up",
          tone === "down" && "text-down",
          tone === "ink" && "text-foreground",
        )}
      >
        {value}
      </dd>
    </div>
  );
}

function StrengthRow({ pick, rank, dim = false }: { pick: StrengthPick; rank: number; dim?: boolean }) {
  return (
    <li className={cn("flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2", dim && "opacity-70")}>
      <div className="min-w-0">
        <span className="mr-2 text-sm text-muted-foreground tabular-nums">{rank}</span>
        <span className="font-medium text-foreground">{pick.symbol}</span>{" "}
        <span className="text-sm text-muted-foreground">{pick.sector}</span>
      </div>
      <div className="flex gap-4 text-sm tabular-nums">
        <span className="text-foreground">{money(pick.close)}</span>
        <span className="text-up">{signedPct(pick.gain12m1Pct)} 12m</span>
        <span className={pick.gain1mPct >= 0 ? "text-muted-foreground" : "text-down"}>
          {signedPct(pick.gain1mPct)} 1m
        </span>
      </div>
    </li>
  );
}

function StrengthPanel({ book }: { book: StrengthBook }) {
  const held = new Set(book.picks.map((pick) => pick.symbol));
  return (
    <section aria-label="Strength picks" className="rounded-xl bg-card px-4 py-4 ring-1 ring-border sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg text-foreground">Strength picks</h2>
        {book.asOfDay ? <p className="text-xs text-muted-foreground">Ranked on the close of {shortDay(book.asOfDay)}</p> : null}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Hold these 3 in equal amounts: the biggest 12-month gainers (skipping the last month), at most one per sector,
        among stocks over $10 that trade $100M+ a day. Every Monday at 9:00 ET a phone alert says what to sell and
        what to buy at the open.
      </p>
      {book.picks.length === 0 ? (
        <p className="mt-3 text-sm text-foreground">The ranking could not be built from today's prices.</p>
      ) : (
        <ol className="mt-3 divide-y divide-border">
          {book.picks.map((pick, index) => (
            <StrengthRow key={pick.symbol} pick={pick} rank={index + 1} />
          ))}
        </ol>
      )}
      {book.next.length ? (
        <p className="mt-2 text-xs text-muted-foreground">
          Next in line: {book.next.map((pick) => `${pick.symbol} (${pick.sector})`).join(", ")}.
        </p>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Backtest Dec 2022–2025: 42% a year against SPY's 18.3%; 2026: +70% against +1%. Worst drop about −52%, nearly
        three times SPY's. With only 3 stocks, a few winners drive the result, and the test used today's stock list,
        which flatters it. Not a guarantee.
      </p>
      {book.top10?.length ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-foreground">Full top 10, any sector (reference)</summary>
          <ol className="mt-2 divide-y divide-border">
            {book.top10.map((pick, index) => (
              <StrengthRow key={pick.symbol} pick={pick} rank={index + 1} dim={!held.has(pick.symbol)} />
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}

function DipPanel({ dips }: { dips: DipBook }) {
  const when =
    dips.buyDay && dips.sellDay
      ? `Buy at the open on ${shortDay(dips.buyDay)}. Sell at the close on ${shortDay(dips.sellDay)}, the 10th trading day.`
      : null;
  return (
    <section
      aria-label="Dip buys"
      className="rounded-xl bg-card px-4 py-4 ring-1 ring-border sm:px-5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg text-foreground">Dip buys</h2>
        {dips.signalDay ? (
          <p className="text-xs text-muted-foreground">From the close on {shortDay(dips.signalDay)}</p>
        ) : null}
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        A sharp two-day drop (RSI(2) under 10) in a stock that is trending up and trades $100M+ a day. Phone
        alerts go out at 9:00 ET, deepest dip first, up to 10 at a time.
      </p>
      <p className={cn("mt-2 text-sm", dips.allowed ? "text-foreground" : "text-down")}>{dips.line}</p>
      {dips.signals.length === 0 ? (
        <p className="mt-3 text-sm text-foreground">No dip signals from the last close.</p>
      ) : (
        <>
          {when ? (
            <p className="mt-3 text-sm text-foreground">
              {dips.allowed ? when : "Shown for reference only. No buy while the market filter is off."}
            </p>
          ) : null}
          <ul className="mt-3 divide-y divide-border">
            {dips.signals.map((dip) => (
              <li key={dip.symbol} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
                <div className="min-w-0">
                  <span className="font-medium text-foreground">{dip.symbol}</span>{" "}
                  <span className="text-sm text-muted-foreground">{dip.name}</span>
                </div>
                <div className="flex gap-4 text-sm tabular-nums">
                  <span className="text-foreground">{money(dip.close)}</span>
                  <span className="text-down">{signedPct(dip.drop2Pct)} 2d</span>
                  <span className="text-muted-foreground">RSI {dip.rsi2}</span>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        No stop: the tested rule sells on day 10 whatever happens. Backtest 2022–2025: 6% a year against SPY's 18%;
        2026: +18% against SPY's +1%. Not a proven edge. Size small.
      </p>
    </section>
  );
}

function FallenRowItem({ row, hold }: { row: FallenRow; hold: number }) {
  const vs = row.spyPct == null ? null : Math.round((row.retPct - row.spyPct) * 10) / 10;
  return (
    <li className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
      <div className="min-w-0">
        <span className="font-medium text-foreground">{row.symbol}</span>{" "}
        <span className="text-sm text-muted-foreground">
          {shortDay(row.day)} at {money(row.entry)}
          {row.sessions < hold ? ` · day ${row.sessions} of ${hold}` : ""}
        </span>
      </div>
      <div className="flex gap-4 text-sm tabular-nums">
        <span className={row.retPct >= 0 ? "text-up" : "text-down"}>{signedPct(row.retPct)}</span>
        <span className="text-muted-foreground">{vs == null ? "SPY —" : `${signedPct(vs)} vs SPY`}</span>
      </div>
    </li>
  );
}

function FallenPanel({ book }: { book: FallenBook }) {
  const record = book.record;
  return (
    <section aria-label="Fallen stocks tracker" className="rounded-xl bg-card px-4 py-4 ring-1 ring-border sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-display text-lg text-foreground">Fallen stocks · paper tracker</h2>
        <p className="text-xs text-muted-foreground">Tracking since {shortDay(book.start)}</p>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">
        Not a buy signal. A big name ({compactCap(book.minCap ?? 50_000_000_000)}+ market cap) at least 50% under its
        1-year high with RSI(14) at 40 or lower, like Oracle in December. Each signal is followed for {book.holdSessions} trading days from its close, against SPY over the
        same days, to see if the setup works on new data before anyone trades it.
      </p>
      <h3 className="mt-3 text-sm font-medium text-foreground">
        {book.asOfDay ? `New on ${shortDay(book.asOfDay)}` : "New today"}
      </h3>
      {book.today.length === 0 ? (
        <p className="mt-1 text-sm text-muted-foreground">No new signal on the last close.</p>
      ) : (
        <ul className="mt-1 divide-y divide-border">
          {book.today.map((signal) => (
            <li key={signal.symbol} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2">
              <div className="min-w-0">
                <span className="font-medium text-foreground">{signal.symbol}</span>{" "}
                <span className="text-sm text-muted-foreground">{signal.name}</span>
              </div>
              <div className="flex gap-4 text-sm tabular-nums">
                <span className="text-foreground">{money(signal.close)}</span>
                <span className="text-muted-foreground">{compactCap(signal.marketCap)}</span>
                <span className="text-down">{signedPct(signal.offHighPct)} from high</span>
                <span className="text-muted-foreground">RSI {signal.rsi}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-3 text-sm font-medium text-foreground">Record so far</h3>
      <p className="mt-1 text-sm text-foreground">
        {record
          ? `${record.count} finished: average ${signedPct(record.avgPct)}, up ${record.upPct}% of the time, ${
              record.vsSpyPct == null ? "SPY not available" : `${signedPct(record.vsSpyPct)} against SPY`
            }${record.vsAllPct == null ? "" : `, ${signedPct(record.vsAllPct)} against every desk stock`}.`
          : `No signal has finished its ${book.holdSessions} days yet.`}{" "}
        <span className="text-muted-foreground">
          It needs 30 or more finished signals, beating SPY, before it means anything.
        </span>
      </p>
      {book.open.length ? (
        <details className="mt-3" open={book.open.length <= 5}>
          <summary className="cursor-pointer text-sm text-foreground">Still running ({book.open.length})</summary>
          <ul className="mt-1 divide-y divide-border">
            {book.open.map((row) => (
              <FallenRowItem key={`${row.symbol}-${row.day}`} row={row} hold={book.holdSessions} />
            ))}
          </ul>
        </details>
      ) : null}
      {book.closed.length ? (
        <details className="mt-3">
          <summary className="cursor-pointer text-sm text-foreground">Finished ({book.closed.length})</summary>
          <ul className="mt-1 divide-y divide-border">
            {book.closed.map((row) => (
              <FallenRowItem key={`${row.symbol}-${row.day}`} row={row} hold={book.holdSessions} />
            ))}
          </ul>
        </details>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">
        Backtest, 5 years, $50B+ names: 98 signals in 25 stocks, up after 20 days 70% of the time against 52% for a
        random day, average +8.3% against +1.1%, and positive every year from 2022 to 2026. Still, 9% fell another 10%
        or more. The test used today's stock list and share counts, which leave out big names that fell and never came
        back, so it flatters this rule.
      </p>
    </section>
  );
}

function PickRank({ n }: { n: number }) {
  return (
    <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-foreground px-1.5 text-xs font-medium text-background tabular-nums">
      {n}
    </span>
  );
}

function pickHeadline(shown: number): string {
  if (shown === 0) return "No swing pick right now.";
  const noun = shown === 1 ? "name" : "names";
  return `${shown} ${noun}. A turn that is live ranks first. Do not buy the dip.`;
}

function rankSwingPicks(plans: Plan[]): Plan[] {
  const stanceRank = { buy: 0, wait: 1, pass: 2 };
  const eligible = plans.filter((plan) => plan.move !== "steady" && plan.stance !== "pass" && plan.trigger != null);
  const closeEnough = eligible.filter((plan) => {
    const distance = plan.distancePct ?? 99;
    return distance <= 3 && distance >= -1.5;
  });
  const pool = closeEnough.length > 0 ? closeEnough : eligible;
  return [...pool]
    .sort((a, b) => {
      if (stanceRank[a.stance] !== stanceRank[b.stance]) return stanceRank[a.stance] - stanceRank[b.stance];
      return Math.abs(a.distancePct ?? 99) - Math.abs(b.distancePct ?? 99) || b.atrPct - a.atrPct;
    })
    .slice(0, PICK_COUNT);
}

function lookupMiss(desk: Desk, raw: string): string | null {
  const query = raw.trim().toUpperCase();
  if (!/^[A-Z]{1,5}$/.test(query)) return null;
  if (desk.plans.some((plan) => plan.symbol === query)) return null;
  const rejected = desk.rejected.find((item) => item.symbol === query);
  if (rejected) return `${query} was charted and removed. ${rejected.reason}`;
  if (desk.qualified.includes(query)) {
    return `${query} still clears $300 million, but it did not make the decision list. Search the pass filter, or it was removed — try the ticker again in a moment if prices failed.`;
  }
  return `${query} is not on the desk. Penny stocks, names under $300 million, warrants, and thin promotion-prone tapes are left out.`;
}

function Empty({
  filter,
  lookup,
  query,
}: {
  filter: FilterId;
  lookup: string | null;
  query: string;
}) {
  if (lookup) {
    return (
      <p className="rounded-xl bg-card px-4 py-5 text-sm text-foreground ring-1 ring-border">{lookup}</p>
    );
  }
  const text =
    filter === "buy"
      ? "No mover buy is armed. That is a normal day. Top 5 lists the closest waits that can still travel."
      : filter === "picks"
        ? "No swing pick in this size. Try All sizes, or open Can move."
        : filter === "movers"
          ? "No wide-range or coiled name is in this size filter."
          : filter === "hold"
            ? "You have not marked a holding. Open a name and tap “I hold this”."
          : query.trim()
            ? "Nothing in this filter matches that search."
            : "Nothing in this filter today.";
  return (
    <p className="rounded-xl bg-card px-4 py-5 text-sm text-muted-foreground ring-1 ring-border">{text}</p>
  );
}

function PlanCard({
  plan,
  holding,
  expanded,
  rank,
  onToggle,
  onHold,
}: {
  plan: Plan;
  holding: boolean;
  expanded: boolean;
  rank?: number;
  onToggle: () => void;
  onHold: () => void;
}) {
  const call = holding ? positionCall(plan) : null;
  return (
    <article className="rounded-xl bg-card p-4 ring-1 ring-border">
      <button type="button" onClick={onToggle} className="w-full text-left" aria-expanded={expanded}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              {rank != null ? <PickRank n={rank} /> : null}
              <h2 className="font-display text-xl leading-none">{plan.symbol}</h2>
              <span className="truncate text-sm text-muted-foreground">{plan.name}</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">{plan.industry}</p>
            <p className="mt-2 text-xs text-muted-foreground">
              {tierLabel(plan.capTier)} · {moveLabel(plan.move)} · {plan.atrPct}% typical day
            </p>
          </div>
          <StanceMark stance={plan.stance} />
        </div>

        <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <p className="font-display text-2xl leading-none tabular-nums">{money(plan.price)}</p>
          <p className={cn("text-sm tabular-nums", plan.changePct >= 0 ? "text-up" : "text-down")}>
            {signedPct(plan.changePct)}
          </p>
          <p className="text-sm text-muted-foreground tabular-nums">{compactCap(plan.marketCap)}</p>
        </div>

        <p className="mt-3 text-sm text-foreground">{plan.location}</p>
        {plan.newsNote ? <p className="mt-2 text-sm text-muted-foreground">{plan.newsNote}</p> : null}

        <dl className="mt-4 grid grid-cols-3 gap-2">
          <Level label="Trigger" value={plan.trigger} tone="ink" />
          <Level label="Invalidation" value={plan.invalidation} tone="down" />
          <Level label="Target" value={plan.target} tone="up" />
        </dl>
      </button>

      <p className="mt-4 border-t border-border pt-3 text-sm font-medium text-foreground">
        {holding && call ? call.label : plan.holdTitle}
      </p>

      {expanded ? (
        <div className="mt-4 flex flex-col gap-4 border-t border-border pt-4">
          <p className="text-sm text-foreground">{holding && call ? call.detail : plan.holdDetail}</p>
          <PriceChart plan={plan} />
          <p className="text-xs text-muted-foreground">
            Dashed lines: invalidation, trigger, target. The solid line is the daily close.
          </p>
          <p className="text-sm text-foreground">{plan.why}</p>
          <p className="text-sm text-foreground">{plan.moveNote}</p>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
            <Mini label="RSI" value={String(plan.rsi)} />
            <Mini label="Risk" value={plan.riskPct == null ? "—" : `${plan.riskPct}%`} />
            <Mini label="Payoff" value={plan.rr == null ? "—" : `${plan.rr.toFixed(1)}×`} />
            <Mini label="To target" value={plan.upsidePct == null ? "—" : `${plan.upsidePct}%`} />
            <Mini
              label="Distance"
              value={plan.distancePct == null ? "—" : `${plan.distancePct > 0 ? "+" : ""}${plan.distancePct}%`}
            />
            <Mini label="20-day" value={money(plan.sma20)} />
            <Mini label="50-day" value={money(plan.sma50)} />
            <Mini label="200-day" value={money(plan.sma200)} />
          </dl>
          <button
            type="button"
            onClick={onHold}
            aria-pressed={holding}
            className={cn(
              "inline-flex h-11 items-center justify-center gap-2 rounded-sm px-3 text-sm font-medium transition-opacity duration-150 ease-out",
              holding
                ? "bg-accent text-accent-foreground"
                : "bg-background text-foreground ring-1 ring-border hover:opacity-80",
            )}
          >
            <Bookmark className="size-4" aria-hidden="true" />
            {holding ? "Marked as a hold" : "I hold this"}
          </button>
        </div>
      ) : null}
    </article>
  );
}

function StanceMark({ stance }: { stance: Stance }) {
  return (
    <span
      className={cn(
        "inline-flex h-7 shrink-0 items-center rounded-full px-2.5 text-xs font-medium",
        stance === "buy" && "bg-up/10 text-up",
        stance === "wait" && "bg-muted text-foreground",
        stance === "pass" && "bg-down/10 text-down",
      )}
    >
      {stanceLabel(stance)}
    </span>
  );
}

function Level({
  label,
  value,
  tone,
}: {
  label: string;
  value: number | null;
  tone: "ink" | "up" | "down";
}) {
  return (
    <div className="min-w-0 rounded-sm bg-background px-2 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          "mt-1 truncate text-sm font-medium tabular-nums",
          tone === "up" && "text-up",
          tone === "down" && "text-down",
          tone === "ink" && "text-foreground",
        )}
      >
        {value == null ? "None" : money(value)}
      </dd>
    </div>
  );
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="truncate tabular-nums text-foreground">{value}</dd>
    </div>
  );
}
