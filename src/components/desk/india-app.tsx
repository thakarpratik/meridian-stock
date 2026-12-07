import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { RefreshCw } from "lucide-react";
import { useState } from "react";

import { cn } from "@/lib/cn";
import { shortDay } from "@/lib/desk/calendar";
import { signedPct } from "@/lib/desk/format";
import type { IndiaBook } from "@/lib/desk/india";
import { loadIndia } from "@/lib/desk/load";
import type { StrengthPick } from "@/lib/desk/types";

function rupees(value: number): string {
  return value.toLocaleString("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 });
}

/** dollarVolM holds millions of rupees here; 10 million is a crore. */
function crore(millions: number): string {
  return `₹${Math.round(millions / 10).toLocaleString("en-IN")} cr/day`;
}

function Row({ pick, rank, dim = false }: { pick: StrengthPick; rank: number; dim?: boolean }) {
  return (
    <li className={cn("flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 py-2", dim && "opacity-70")}>
      <div className="min-w-0">
        <span className="mr-2 text-sm text-muted-foreground tabular-nums">{rank}</span>
        <span className="font-medium text-foreground">{pick.symbol}</span>{" "}
        <span className="text-sm text-muted-foreground">
          {pick.name} · {pick.sector}
        </span>
      </div>
      <div className="flex flex-wrap gap-x-4 text-sm tabular-nums">
        <span className="text-foreground">{rupees(pick.close)}</span>
        <span className="text-up">{signedPct(pick.gain12m1Pct)} 12m</span>
        <span className={pick.gain1mPct >= 0 ? "text-muted-foreground" : "text-down"}>
          {signedPct(pick.gain1mPct)} 1m
        </span>
        <span className="text-muted-foreground">{crore(pick.dollarVolM)}</span>
      </div>
    </li>
  );
}

export function IndiaApp({ initial }: { initial: IndiaBook }) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: ["india"],
    queryFn: () => loadIndia({ data: { force: false } }),
    initialData: initial,
    staleTime: 5 * 60_000,
  });
  const book = query.data;
  const strength = book.strength;
  const held = new Set(strength.picks.map((pick) => pick.symbol));
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function refresh() {
    setRefreshing(true);
    setError(null);
    try {
      queryClient.setQueryData(["india"], await loadIndia({ data: { force: true } }));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Refresh failed.");
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <div className="mx-auto min-h-screen w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
      <header className="flex flex-col gap-4 border-b border-border pb-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">India · NSE</p>
            <h1 className="mt-1 text-3xl leading-none text-foreground">Meridian</h1>
            <p className="mt-2 max-w-xl text-sm text-muted-foreground">
              Strength picks on the Nifty 200. The same ranking as the US desk, priced in rupees.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex h-11 rounded-sm bg-card p-1 ring-1 ring-border">
              <Link to="/" className="inline-flex h-9 items-center rounded-sm px-3 text-sm font-medium text-foreground">
                US
              </Link>
              <span className="inline-flex h-9 items-center rounded-sm bg-accent px-3 text-sm font-medium text-accent-foreground">
                India
              </span>
            </div>
            <button
              type="button"
              onClick={() => void refresh()}
              disabled={refreshing}
              className="inline-flex h-11 items-center gap-2 rounded-sm border border-border bg-card px-3 text-sm font-medium text-foreground transition-opacity duration-150 ease-out hover:opacity-80 disabled:opacity-50"
            >
              <RefreshCw className={cn("size-4", refreshing && "animate-spin")} aria-hidden="true" />
              {refreshing ? "Reading prices" : "Refresh"}
            </button>
          </div>
        </div>
        {book.nifty ? (
          <p className="text-sm text-foreground">
            Nifty 50 {book.nifty.price.toLocaleString("en-IN", { maximumFractionDigits: 0 })}{" "}
            <span className={book.nifty.changePct >= 0 ? "text-up" : "text-down"}>{signedPct(book.nifty.changePct)}</span>
          </p>
        ) : null}
        {error ? <p className="text-sm text-down">{error}</p> : null}
      </header>

      <section className="mt-6 flex flex-col gap-4">
        <section aria-label="India strength picks" className="rounded-xl bg-card px-4 py-4 ring-1 ring-border sm:px-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-display text-lg text-foreground">Strength picks</h2>
            {strength.asOfDay ? (
              <p className="text-xs text-muted-foreground">Ranked on the NSE close of {shortDay(strength.asOfDay)}</p>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Hold these 3 in equal amounts: the biggest 12-month gainers (skipping the last month), at most one per
            sector, among Nifty 200 stocks over ₹50 that trade ₹25 crore+ a day. Check once a week, on Monday: sell
            what dropped out, buy what came in. No phone alerts for India.
          </p>
          {strength.picks.length === 0 ? (
            <p className="mt-3 text-sm text-foreground">The ranking could not be built from today's prices.</p>
          ) : (
            <ol className="mt-3 divide-y divide-border">
              {strength.picks.map((pick, index) => (
                <Row key={pick.symbol} pick={pick} rank={index + 1} />
              ))}
            </ol>
          )}
          {strength.next.length ? (
            <p className="mt-2 text-xs text-muted-foreground">
              Next in line: {strength.next.map((pick) => `${pick.symbol} (${pick.sector})`).join(", ")}.
            </p>
          ) : null}
          <p className="mt-3 text-xs text-muted-foreground">
            Backtest Dec 2022–Dec 2026, weekly: these top 3 made about 24% a year, with a worst drop of −58%. Simply
            holding every eligible Nifty 200 stock equally made 22% with a −20% drop, so the top 3 added little for
            far more risk. The top 10 below, any sector, made about 37% with a −30% drop. The Nifty 50 made 8.4%. The
            test used today's stock list, which flatters all of these. Not a guarantee.
          </p>
          {strength.top10.length ? (
            <details className="mt-3" open>
              <summary className="cursor-pointer text-sm text-foreground">Top 10, any sector</summary>
              <ol className="mt-2 divide-y divide-border">
                {strength.top10.map((pick, index) => (
                  <Row key={pick.symbol} pick={pick} rank={index + 1} dim={!held.has(pick.symbol)} />
                ))}
              </ol>
            </details>
          ) : null}
        </section>
      </section>

      <footer className="mt-10 border-t border-border pt-5 text-sm text-muted-foreground">
        <p>
          The book is the Nifty 200 as NSE listed it on 7 Dec 2026. {book.priced} of {book.scanned} priced. Prices
          from Yahoo Finance daily bars; today's bar counts only after the 15:30 IST close. Read at{" "}
          {new Date(book.asOf).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST. The page caches for 30
          minutes.
        </p>
        <p className="mt-3">
          Meridian is a mechanical checklist, not a broker and not advice. You can lose money. Nothing here is an
          instruction to buy or sell in your account.
        </p>
      </footer>
    </div>
  );
}
