import { requirePermissions } from "~~/server/utils/user/permissions"
import * as z from "zod";
import { shopItems } from "~~/db/schema";
import { eq } from "drizzle-orm";
import { sendShopUpdate } from "~~/server/utils/external/slack";

export default defineEventHandler(async event => {
    await requirePermissions(event, ["items"]);

    // i love typescript
    const id = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
    }).parse).then(p => p.id);

    const [item] = await db.select().from(shopItems).where(eq(shopItems.id, id));
    if (!item) {
        throw createError({
            statusCode: 404,
            message: "Item not found"
        })
    }

    await db.delete(shopItems).where(eq(shopItems.id, id));
    await blob.del(item.image).catch(console.error);
    event.waitUntil(sendShopUpdate("deleted", item));
    sendNoContent(event);
})