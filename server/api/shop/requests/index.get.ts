import { desc, and, eq } from "drizzle-orm";
import * as z from "zod";
import { shopRequests, users } from "~~/db/schema";

const requestStatuses = ["idle", "claimed", "accepted", "rejected"] as const;

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const userId = await resolveUserScope(event, session.user.id);

    const { status } = await getValidatedQuery(event, z.object({
        status: z.enum(requestStatuses).optional(),
    }).parse);

    // a request only ever comes back to its own user or to an admin, so the email is fine to send along
    const rows = await db.select({ request: shopRequests, username: users.username, email: users.email })
        .from(shopRequests)
        .leftJoin(users, eq(users.hcaId, shopRequests.user))
        .where(and(
            userId ? eq(shopRequests.user, userId) : undefined,
            status ? eq(shopRequests.status, status) : undefined,
        ))
        .orderBy(desc(shopRequests.timestamp));

    return rows.map(({ request, username, email }) => ({ ...request, username, email }));
})
