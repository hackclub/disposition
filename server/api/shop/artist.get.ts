import { and, asc, desc, eq, ne } from "drizzle-orm";
import { shopItems } from "~~/db/schema";
import { db } from "~~/server/utils/db";
import * as z from "zod";

export default defineEventHandler(async event => {
    const { name } = await getValidatedQuery(event, z.object({
        name: z.string().trim().min(1),
    }).parse);

    return db.select(publicItemColumns).from(shopItems)
        .where(and(eq(shopItems.artist, name), ne(shopItems.media, "other")))
        .orderBy(asc(shopItems.media), desc(shopItems.id));
});
