/**
 * Stands in for `@/lib/desk/load` in the static build (vite.static.config.ts).
 * There is no server, so the loader reads desk.json, the snapshot the
 * scheduled job writes next to the page.
 */
import type { Desk } from "@/lib/desk/types";

export type Snapshot = { desk: Desk };

let latest: Promise<Snapshot> | null = null;

export function readSnapshot(force = false): Promise<Snapshot> {
  if (!latest || force) {
    latest = fetch(`./desk.json?t=${Date.now()}`, { cache: "no-store" })
      .then((response) => {
        if (!response.ok) throw new Error("No prices yet. The desk fills in after the next scheduled update.");
        return response.json() as Promise<Snapshot>;
      })
      .catch((error: unknown) => {
        latest = null;
        throw error;
      });
  }
  return latest;
}

type Input = { data: { force: boolean } };

export async function loadDesk({ data }: Input): Promise<Desk> {
  return (await readSnapshot(data.force)).desk;
}
