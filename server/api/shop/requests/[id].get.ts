import { eq } from "drizzle-orm";
import * as z from "zod";
import { shopRequests, users } from "~~/db/schema";
import { getPermissions } from "~~/server/utils/user/permissions"

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { permissions } = await getPermissions(event);
    const admin = permissions.includes("requests");

    const id = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
    }).parse).then(p => p.id);

    const [row] = await db.select({ request: shopRequests, username: users.username, email: users.email })
        .from(shopRequests)
        .leftJoin(users, eq(users.hcaId, shopRequests.user))
        .where(eq(shopRequests.id, id));

    // 404 and not 403 for other people's requests, so ids can't be probed
    if (!row || (!admin && row.request.user !== session.user.id)) {
        throw createError({ statusCode: 404, message: "Request not found" });
    }

    return { ...row.request, username: row.username, email: permissions.includes("pii") || row.request.user === session.user.id ? row.email : null };
});
