import { createFileRoute } from "@tanstack/react-router";

import { getBrief } from "@/lib/desk/brief";
import { getDesk } from "@/lib/desk/build";

/** The DipBrief feed as JSON. See `Brief` for the shape. Public: the reel builder and the website read it. */
export const Route = createFileRoute("/api/brief")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const brief = await getBrief(await getDesk(false));
          return Response.json(brief, {
            headers: {
              "cache-control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
              "access-control-allow-origin": "*",
            },
          });
        } catch (error) {
          return Response.json(
            { error: error instanceof Error ? error.message : "The brief could not be built." },
            { status: 503, headers: { "cache-control": "no-store" } },
          );
        }
      },
    },
  },
});
