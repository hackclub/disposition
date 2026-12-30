import * as z from "zod";
import { and, eq, sql } from "drizzle-orm";
import { shopItems, shopOrders, balanceEvents, addresses, users } from "~~/db/schema";
import { OrderPostBody } from "~~/server/utils/shop/order";
import { sendNotification } from "~~/server/utils/notification";
import { queueRunway, syncRunwayCurrency, syncRunwayOrder } from "~~/server/utils/external/runway";

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);

    const form = await readFormData(event);
    const parsed = OrderPostBody.safeParse(Object.fromEntries(form));
    if (!parsed.success) {
        throw createError({
            statusCode: 400,
            message: "Invalid input",
            data: z.flattenError(parsed.error),
        })
    }

    const [item] = await db.select().from(shopItems)
        .where(eq(shopItems.id, parsed.data.item));
    if (!item) throw createError({ statusCode: 404, message: "Item not found" });
    if (item.media !== "other" && parsed.data.quantity > 1) throw createError({ statusCode: 400, message: "Cannot order more than 1 record per person" })
    if (parsed.data.quantity > item.maxQuantity) throw createError({ statusCode: 400, message: "Cannot order more than the max quantity allowed" })
    if (item.harmonic && !(await userHasHarmonicProject(session.user.id))) throw createError({ statusCode: 403, message: "Unauthorized to buy a harmonic item" })

    const [address] = await db.select({ id: addresses.id }).from(addresses)
        .where(and(eq(addresses.id, parsed.data.address), eq(addresses.user, session.user.id)));
    if (!address) {
        throw createError({ statusCode: 404, message: "Address not found" });
    }

    const { result, balance } = await db.transaction(async tx => {
        // u gotta lock that shi
        await tx.select({ hcaId: users.hcaId }).from(users)
            .where(eq(users.hcaId, session.user.id))
            .for("update");

        const [{ balance } = { balance: 0 }] = await tx.select({
            balance: sql<number>`coalesce(sum(${balanceEvents.value}), 0)`,
        })
            .from(balanceEvents)
            .where(eq(balanceEvents.user, session.user.id));

        if (balance < item.price * parsed.data.quantity) {
            throw createError({
                statusCode: 422,
                message: "Insufficient balance"
            })
        }

        const [result] = await tx.insert(shopOrders).values({
            user: session.user.id,
            item: item.id,
            quantity: parsed.data.quantity,
            message: parsed.data.message || null,
            shippingAddress: address.id,
        }).returning({ id: shopOrders.id });

        await tx.insert(balanceEvents).values({
            user: session.user.id,
            description: `Shop order ${result!.id} (automated)`,
            value: -(item.price * parsed.data.quantity),
            author: "system",
        });

        return { result: result!, balance };
    });

    queueRunway(async () => {
        await syncRunwayOrder(result.id);
        await syncRunwayCurrency();
    });

    if (item.media === "other") {
        await sendNotification({
            title: `ℹ️ Order #${result.id}: Placed`,
            description: `🛍️ x${parsed.data.quantity} ${item.album}`,
            user: session.user.id
        });
    } else {
        await sendNotification({
            title: `ℹ️ Order #${result.id}: Placed`,
            description: `📀 ${item.album} by ${item.artist}`,
            user: session.user.id
        });
    }

    setResponseStatus(event, 201);
    return {
        id: result.id,
        balance: balance - item.price * parsed.data.quantity
    };
})
