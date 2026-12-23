import { eq } from "drizzle-orm";
import * as z from "zod";
import { addresses, shopItems, shopOrders, users } from "~~/db/schema";
import { publicOrderColumns } from "~~/server/utils/shop/order";
import { getPermissions } from "~~/server/utils/user/permissions"

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { permissions } = await getPermissions(event);
    const admin = permissions.includes("orders");
    const pii = permissions.includes("pii");

    const id = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
    }).parse).then(p => p.id);

    let result;
    if (admin) {
        [result] = await db.select({
            order: shopOrders,
            address: addresses,
            user: pii ? privateUserColumns : publicUserColumns,
            item: shopItems
        })
            .from(shopOrders)
            .leftJoin(addresses, eq(addresses.id, shopOrders.shippingAddress))
            .leftJoin(users, eq(users.hcaId, shopOrders.user))
            .leftJoin(shopItems, eq(shopItems.id, shopOrders.item))
            .where(eq(shopOrders.id, id));
    } else {
        [result] = await db.select({
            order: publicOrderColumns,
            address: addresses,
            user: publicUserColumns,
            item: publicItemColumns
        })
            .from(shopOrders)
            .leftJoin(addresses, eq(addresses.id, shopOrders.shippingAddress))
            .leftJoin(users, eq(users.hcaId, shopOrders.user))
            .leftJoin(shopItems, eq(shopItems.id, shopOrders.item))
            .where(eq(shopOrders.id, id));
    }

    // my opps out here probing order id's so i return 404 on all
    if (!result || (!admin && result.order.user !== session.user.id)) {
        throw createError({ statusCode: 404, message: "Order not found" });
    }

    return {
        id: result.order.id,
        user: result.user,
        item: result.item,
        quantity: result.order.quantity,
        status: result.order.status,
        message: result.order.message,
        internalMessage: "internalMessage" in result.order ? result.order.internalMessage : undefined,
        tracking: result.order.tracking,
        // other people's addresses need pii on top of orders
        shippingAddress: pii || result.order.user === session.user.id ? result.address : null,
        timestamp: result.order.timestamp
    };
});
