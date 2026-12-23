import { requirePermissions } from "~~/server/utils/user/permissions";
import { syncRunway } from "~~/server/utils/external/runway";

export default defineEventHandler(async event => {
    await requirePermissions(event, ["orders", "ships"]);

    if (!useRuntimeConfig().runway.key) throw createError({
        statusCode: 500,
        message: "Runway isn't configured on this server (RUNWAY_KEY is missing)."
    });

    const sent = await syncRunway(true);
    const all = [...sent.events, ...sent.commitments, ...sent.currency];
    const result = {
        events: sent.events.length,
        commitments: sent.commitments.length,
        currency: sent.currency.length,
        replayed: all.filter(entry => entry.replayed).length,
        failed: all.filter(entry => !entry.ok).length,
    };

    console.log("[runway] backfill:", JSON.stringify(result));
    if (result.failed) throw createError({
        statusCode: 502,
        message: `Runway backfill stopped with ${result.failed} failed requests. Run it again once runway is reachable.`,
        data: result
    });
    return result;
})
