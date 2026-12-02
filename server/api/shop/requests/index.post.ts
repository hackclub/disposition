import { RequestPostBody } from "~~/server/utils/shop/request";
import * as z from "zod";
import { shopRequests } from "~~/db/schema";
import { sendNotification } from "~~/server/utils/notification";

export default defineEventHandler(async event => {
    await requireUserSession(event);
    const session = await getUserSession(event);

    const form = await readFormData(event);
    const parsed = RequestPostBody.safeParse(Object.fromEntries(form));

    if (!parsed.success) {
        throw createError({
            statusCode: 400,
            message: "Invalid input",
            data: z.flattenError(parsed.error),
        })
    }
    const fields = parsed.data;

    const request: typeof shopRequests.$inferInsert = {
        album: fields.album,
        artist: fields!.artist! ?? fields.media != "other",
        media: fields.media,
        message: fields.message,
        user: session.user!.id
    }

    const [result] = await db.insert(shopRequests).values(request).returning({ id: shopRequests.id });

    if (fields.media == "other") {
        await sendNotification({
            title: `Request #${result!.id}: Received`,
            description: `📜 ${fields.album}`,
            user: session.user!.id
        });
    } else {
        await sendNotification({
            title: `Request #${result!.id}: Received`,
            description: `📀 ${fields.album} by ${fields.artist}\nMedia: ${fields.media}`,
            user: session.user!.id
        });
    }

    setResponseStatus(event, 201);
    return { id: result!.id };
})