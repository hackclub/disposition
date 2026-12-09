import { eq } from "drizzle-orm";
import * as z from "zod";
import { shopItems, shopOrders } from "~~/db/schema";
import { sendNotification } from "~~/server/utils/notification";
import { OrderAdminPatchBody, OrderPatchBody } from "~~/server/utils/shop/order";
import { isAdmin } from "~~/server/utils/requireAdmin"
import { queueRunway, syncRunwayOrder } from "~~/server/utils/external/runway";

const orderStatusLabels: Record<string, string> = {
    idle: "Idle",
    claimed: "Claimed",
    fulfilled: "Fulfilled",
    cancelled: "Cancelled",
};

export default defineEventHandler(async event => {
    await requireUserSession(event);
    const { admin, session } = await isAdmin(event);

    const id = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
    }).parse).then(p => p.id);

    const body = await readFormData(event);

    const schema = admin ? OrderAdminPatchBody : OrderPatchBody;
    const parsed = schema.safeParse(Object.fromEntries(body));
    if (!parsed.success) throw createError({
        statusCode: 400,
        message: "Invalid input",
        data: z.flattenError(parsed.error),
    });
    
    const [existing] = await db.select().from(shopOrders)
        .where(eq(shopOrders.id, id));
    if (!existing) throw createError({ statusCode: 404, message: "Order not found" });
    if (!admin && existing.user != session.user.id) throw createError({ statusCode: 403, message: "Forbidden from patching this order" })
    if (!admin && parsed.data.status == "cancelled" && (existing.status == "claimed" || existing.status == "fulfilled")) throw createError({ statusCode: 409, message: "Cannot cancel a claimed or fulfilled order." });

    await db.update(shopOrders)
        .set(parsed.data)
        .where(eq(shopOrders.id, id));

    if (parsed.data.status && parsed.data.status !== existing.status) queueRunway(() => syncRunwayOrder(id, true));

    if (admin) {
        const newStatus = "status" in parsed.data && parsed.data.status !== existing.status ? parsed.data.status : undefined;
        const newTracking = "tracking" in parsed.data && parsed.data.tracking !== existing.tracking ? parsed.data.tracking : undefined;

        if (newStatus || newTracking) {
            const [item] = await db.select({ album: shopItems.album, artist: shopItems.artist })
                .from(shopItems)
                .where(eq(shopItems.id, existing.item));

            const lines: string[] = [];
            if (item) lines.push(`📀 ${item.album} by ${item.artist}`);
            if (newStatus) lines.push(`ℹ️ Status: ${orderStatusLabels[newStatus] ?? newStatus}`);
            if (newTracking) lines.push(`🚚 Tracking: ${newTracking}`);

            await sendNotification({
                title: newStatus
                    ? `Order #${id}: ${orderStatusLabels[newStatus] ?? newStatus}`
                    : `Order #${id} updated`,
                description: lines.join("\n"),
                user: existing.user
            });
        }
    }

    return { id };
});
