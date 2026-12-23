import { notifications, users } from "~~/db/schema";
import { eq, and, desc } from "drizzle-orm";
import * as z from "zod";
import type { Notification, NotificationType } from "~~/shared/types/notification";
import { hasPermissions } from "~~/server/utils/user/permissions"

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { value: admin } = await hasPermissions(event, ["notifications"]);
    const userId = await resolveUserScope(event, session.user.id, "notifications");

    const { readFilter } = await getValidatedQuery(event, z.object({
        readFilter: z.coerce.string().optional().default("unread"),
    }).parse);

    const rows = await db.select({
        notification: notifications,
        user: {
            id: users.hcaId,
            username: users.username
        }
    })
        .from(notifications)
        .leftJoin(users, eq(users.hcaId, notifications.user))
        .where(and(
            userId ? eq(notifications.user, userId) : undefined,
            readFilter !== "all" ? eq(notifications.read, readFilter === "read") : undefined
        ))
        .orderBy(desc(notifications.id))

    return rows.map((notification): Notification => ({
        serverId: notification.notification.id,
        type: "notification",
        title: notification.notification.title,
        description: notification.notification.description,
        timestamp: notification.notification.timestamp,
        read: notification.notification.read,
        user: admin ? {
            id: notification.user!.id,
            username: notification.user!.username
        } : undefined
    }))
})