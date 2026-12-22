import { and, eq } from "drizzle-orm";
import * as z from "zod";
import { ships } from "~~/db/schema";
import { upsertShipRecord } from "~~/server/utils/external/airtable";
import { AIRTABLE_ERROR_HIDDEN } from "~~/server/utils/project/project";
import { hasPermissions, requirePermissions } from "~~/server/utils/user/permissions";

// pushes an accepted ship to airtable again, overwriting the row if it's already there
export default defineEventHandler(async event => {
    await requirePermissions(event, ["ships"]);
    const { value: pii } = await hasPermissions(event, ["pii"]);

    const { id, shipId } = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
        shipId: z.coerce.number().int().positive()
    }).parse);

    const [ship] = await db.select({ status: ships.status }).from(ships).where(and(eq(ships.id, shipId), eq(ships.project, id)));
    if (!ship) throw createError({ statusCode: 404, message: "Ship not found" });
    if (ship.status !== "accepted") throw createError({
        statusCode: 409,
        message: "Only accepted ships go to Airtable."
    });

    try {
        await upsertShipRecord(shipId);
    } catch (err: any) {
        throw createError({
            statusCode: 502,
            message: pii ? `Airtable sync failed: ${err?.data?.error?.message ?? err?.message ?? "unknown error"}` : AIRTABLE_ERROR_HIDDEN
        });
    }
    sendNoContent(event);
})
