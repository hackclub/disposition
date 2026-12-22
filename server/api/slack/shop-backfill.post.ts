import { asc } from "drizzle-orm";
import { shopItems } from "~~/db/schema";
import { requireAdmin } from "~~/server/utils/requireAdmin";
import { sendShopUpdate } from "~~/server/utils/external/slack";

export default defineEventHandler(async event => {
    await requireAdmin(event);

    const items = await db.select().from(shopItems).orderBy(asc(shopItems.added));
    for (const item of items) await sendShopUpdate("added", item);

    console.log(`[slack] shop backfill: posted ${items.length} items`);
    return { items: items.length };
})
