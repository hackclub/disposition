import { AnnouncementPostBody } from "~~/server/utils/notification";
import type { Notification } from "~~/shared/types/notification";
import { sendSlackNotification } from "~~/server/utils/external/slack";
import * as z from "zod";
import { eq } from "drizzle-orm";
import { announcements, users } from "~~/db/schema";

export default defineEventHandler(async event => {
    const session = await requirePermissions(event, ["announcements"]);

    const form = await readFormData(event);
    const parsed = AnnouncementPostBody.safeParse(Object.fromEntries(form));
    if (!parsed.success) throw createError({
        statusCode: 400,
        message: "Invalid data",
        data: z.flattenError(parsed.error)
    })

    const channel = useRuntimeConfig().slack.announcementChannel;
    if (parsed.data.slackChannel && !channel) throw createError({
        statusCode: 400,
        message: "No Slack announcement channel is set up (SLACK_ANNOUNCEMENT_CHANNEL)"
    })

    const announcement: typeof announcements.$inferInsert = {
        title: parsed.data.title,
        description: parsed.data.description,
        author: session.user.id
    }

    const [result] = await db.insert(announcements).values(announcement).returning();

    const notification: Notification = {
        serverId: result!.id,
        type: "announcement",
        title: result!.title,
        description: result!.description,
        timestamp: result!.timestamp,
        read: false,
    };

    if (parsed.data.slackDm) {
        const recipients = await db.select({ slackId: users.slackId }).from(users).where(eq(users.system, false));

        // DMing everyone takes a while (slack rate limits), so it finishes after the response instead of holding the admin's request open
        event.waitUntil(Promise.allSettled(recipients.map(r => sendSlackNotification(r.slackId, notification))).then(results => {
            const failed = results.filter(r => r.status === "rejected");
            if (failed.length) console.error(`[announcement ${result!.id}] slack DM failed for ${failed.length}/${results.length} users`, failed.map(f => f.reason?.data?.error ?? f.reason));
        }));
    }

    // the announcement is saved by now, so a failed channel post is reported back instead of failing the whole request
    let channelError: string | undefined;
    if (parsed.data.slackChannel) {
        try {
            await sendSlackNotification(channel!, notification);
        } catch (err: any) {
            console.error(`[announcement ${result!.id}] slack channel post failed`, err);
            channelError = err?.data?.error ?? err?.message ?? "unknown error";
        }
    }

    setResponseStatus(event, 201);
    return { id: result!.id, channelError };
})
