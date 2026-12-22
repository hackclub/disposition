import { and, eq, inArray } from "drizzle-orm";
import * as z from "zod";
import { balanceEvents, shopItems, shopOrders, users } from "~~/db/schema";
import { sendNotification } from "~~/server/utils/notification";
import { OrderAdminPatchBody, OrderPatchBody } from "~~/server/utils/shop/order";
import { hasPermissions } from "~~/server/utils/user/permissions"
import { queueRunway, syncRunwayCurrency, syncRunwayOrder } from "~~/server/utils/external/runway";
import { isHcbLink, needsTracking, TRACKING_REQUIRED_MESSAGE } from "~~/shared/utils/tracking";

const orderStatusLabels: Record<string, string> = {
    idle: "Idle",
    claimed: "Claimed",
    fulfilled: "Fulfilled",
    cancelled: "Cancelled",
};

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { value: admin } = await hasPermissions(event, ["orders"]);

    const id = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
    }).parse).then(p => p.id);

    const body = await readFormData(event);

    const schema = admin ? OrderAdminPatchBody : OrderPatchBody;
    const parsed = schema.safeParse(Object.fromEntries(body));
    if (!parsed.success) {
        const flat = z.flattenError(parsed.error);
        throw createError({
            statusCode: 400,
            message: Object.values(flat.fieldErrors).flat()[0] ?? "Invalid input",
            data: flat,
        });
    }
    
    const [order] = await db.select({ user: shopOrders.user }).from(shopOrders)
        .where(eq(shopOrders.id, id));
    if (!order) throw createError({ statusCode: 404, message: "Order not found" });
    if (!admin && order.user != session.user.id) throw createError({ statusCode: 403, message: "Forbidden from patching this order" })

    const { existing, refunded } = await db.transaction(async tx => {
        // same lock as checkout, so a cancel and a purchase can't race on the balance
        await tx.select({ hcaId: users.hcaId }).from(users)
            .where(eq(users.hcaId, order.user))
            .for("update");
        const [existing] = await tx.select().from(shopOrders)
            .where(eq(shopOrders.id, id))
            .for("update");
        if (!existing) throw createError({ statusCode: 404, message: "Order not found" });
        if (!admin && parsed.data.status == "cancelled" && existing.status != "idle") throw createError({ statusCode: 409, message: "Only idle orders can be cancelled." });

        // fulfilling, or touching the tracking of a fulfilled order, has to leave a link behind.
        // saving notes on an older fulfilled order that never got one still works
        if (admin) {
            const data = parsed.data as z.infer<typeof OrderAdminPatchBody>;
            const fulfilling = data.status === "fulfilled" && existing.status !== "fulfilled";
            const tracking = "tracking" in data ? data.tracking : existing.tracking;
            if ((fulfilling || "tracking" in data) && needsTracking(data.status ?? existing.status, tracking))
                throw createError({ statusCode: 400, message: TRACKING_REQUIRED_MESSAGE });
        }

        if (Object.keys(parsed.data).length) await tx.update(shopOrders)
            .set(parsed.data)
            .where(eq(shopOrders.id, id));

        if (!parsed.data.status || parsed.data.status === existing.status) return { existing, refunded: 0 };

        // a cancelled order should net to 0 coins, any other status to what checkout charged (quantity included),
        // so cancelling twice or un-cancelling never moves coins twice
        const charged = `Shop order ${id} (automated)`;
        const events = await tx.select({ description: balanceEvents.description, value: balanceEvents.value })
            .from(balanceEvents)
            .where(and(
                eq(balanceEvents.user, existing.user),
                eq(balanceEvents.author, "system"),
                inArray(balanceEvents.description, [charged, `Shop order ${id} refunded (automated)`, `Shop order ${id} recharged (automated)`]),
            ));
        const target = parsed.data.status === "cancelled" ? 0 : events.find(e => e.description === charged)?.value ?? 0;
        const delta = target - events.reduce((sum, e) => sum + e.value, 0);
        if (delta) await tx.insert(balanceEvents).values({
            user: existing.user,
            value: delta,
            description: `Shop order ${id} ${delta > 0 ? "refunded" : "recharged"} (automated)`,
            author: "system",
        });

        return { existing, refunded: delta };
    });

    if (parsed.data.status && parsed.data.status !== existing.status) queueRunway(async () => {
        await syncRunwayOrder(id, true);
        if (refunded) await syncRunwayCurrency();
    });

    if (admin) {
        const newStatus = "status" in parsed.data && parsed.data.status !== existing.status ? parsed.data.status : undefined;
        const newTracking = "tracking" in parsed.data && parsed.data.tracking !== existing.tracking ? parsed.data.tracking : undefined;

        if (newStatus || newTracking) {
            const [item] = await db.select({ album: shopItems.album, artist: shopItems.artist })
                .from(shopItems)
                .where(eq(shopItems.id, existing.item));

            const lines: string[] = [];
            if (item) lines.push(item.artist ? `📀 ${item.album} by ${item.artist}` : `📦 ${item.album}`);
            if (newStatus) lines.push(`ℹ️ Status: ${orderStatusLabels[newStatus] ?? newStatus}`);
            if (newTracking) lines.push(isHcbLink(newTracking) ? `💳 Sent as an HCB grant: ${newTracking}` : `🚚 Tracking: ${newTracking}`);
            if (refunded) lines.push(refunded > 0 ? `🪙 Refunded ${refunded} coins` : `🪙 Charged ${-refunded} coins`);

            // the order is already saved by now, so a slack dm that fails shouldn't make the save look failed
            try {
                await sendNotification({
                    title: newStatus
                        ? `Order #${id}: ${orderStatusLabels[newStatus] ?? newStatus}`
                        : `Order #${id} updated`,
                    description: lines.join("\n"),
                    user: existing.user
                });
            } catch (err) {
                console.error("[shop] failed to send order notification:", err);
            }
        }
    }

    return { id };
});
