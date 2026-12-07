import { createFileRoute, type ErrorComponentProps } from "@tanstack/react-router";

import { IndiaApp } from "@/components/desk/india-app";
import { loadIndia } from "@/lib/desk/load";

export const Route = createFileRoute("/india")({
  loader: () => loadIndia({ data: { force: false } }),
  component: India,
  pendingComponent: IndiaPending,
  errorComponent: IndiaError,
});

function India() {
  const book = Route.useLoaderData();
  return <IndiaApp initial={book} />;
}

function IndiaPending() {
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-8 sm:px-6">
      <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">India · NSE</p>
      <h1 className="mt-1 font-display text-3xl leading-none">Meridian</h1>
      <p className="mt-4 max-w-md text-sm text-muted-foreground">Reading Nifty 200 prices.</p>
    </main>
  );
}

function IndiaError({ error }: ErrorComponentProps) {
  const message = error instanceof Error ? error.message : "NSE prices did not load.";
  return (
    <main className="mx-auto flex min-h-screen w-full max-w-6xl flex-col px-4 py-8 sm:px-6">
      <p className="text-xs font-medium tracking-widest text-muted-foreground uppercase">India · NSE</p>
      <h1 className="mt-1 font-display text-3xl leading-none">Meridian</h1>
      <p className="mt-4 max-w-md text-sm text-foreground">NSE prices did not load.</p>
      <p className="mt-2 max-w-md text-sm break-words text-down">{message}</p>
    </main>
  );
}
