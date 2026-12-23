import { desc, and, eq } from "drizzle-orm";
import * as z from "zod";
import { shopRequests, users } from "~~/db/schema";
import { hasPermissions } from "~~/server/utils/user/permissions";

const requestStatuses = ["idle", "claimed", "accepted", "rejected"] as const;

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const userId = await resolveUserScope(event, session.user.id, "requests");
    const { value: pii } = await hasPermissions(event, ["pii"]);

    const { status } = await getValidatedQuery(event, z.object({
        status: z.enum(requestStatuses).optional(),
    }).parse);

    // a request only ever comes back to its own user or to someone with the requests permission, other people's emails need pii too
    const rows = await db.select({ request: shopRequests, username: users.username, email: users.email })
        .from(shopRequests)
        .leftJoin(users, eq(users.hcaId, shopRequests.user))
        .where(and(
            userId ? eq(shopRequests.user, userId) : undefined,
            status ? eq(shopRequests.status, status) : undefined,
        ))
        .orderBy(desc(shopRequests.timestamp));

    return rows.map(({ request, username, email }) => ({ ...request, username, email: pii || request.user === session.user.id ? email : null }));
})
