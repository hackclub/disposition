import { asc, desc } from "drizzle-orm";
import { shopItems } from "~~/db/schema";
import { hasPermissions } from "~~/server/utils/user/permissions";

export default defineEventHandler(async event => {
    // hasPermissions and not requirePermissions because you DONT need to be logged in to view the shop (avoiding a #meta post)
    const { value: admin } = await hasPermissions(event, ["items"]);
    if (admin)
        return await db.select().from(shopItems).orderBy(desc(shopItems.added));
    return await db.select(publicItemColumns).from(shopItems).orderBy(asc(shopItems.price));
})