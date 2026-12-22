import type { H3Event } from "h3";
import * as z from "zod";
import type { Permission } from "~~/shared/types/auth";

// resolves the ?user= query param of an endpoint
// "me" -> your id
// another id or "all" -> needs the given permission; "all" resolves to undefined (= no user filter)
export async function resolveUserScope(event: H3Event, sessionUserId: string, permission: Permission) {
    const { user } = await getValidatedQuery(event, z.object({
        user: z.string().default("me"),
    }).parse);

    if (user === "me" || user === sessionUserId) return sessionUserId;

    await requirePermissions(event, [permission]);
    return user === "all" ? undefined : user;
}
