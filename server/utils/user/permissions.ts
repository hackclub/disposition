import type { UserSession } from "#auth-utils";
import { eq, getTableColumns } from "drizzle-orm";
import type { SelectedFields } from "drizzle-orm";
import type { H3Event } from "h3";
import { users } from "~~/db/schema";
import type { Permission } from "~~/shared/types/auth";

export async function requirePermissions(event: H3Event, perms: Permission[]) {
    const session = await requireUserSession(event);
    const { permissions } = await getPermissions(event);
    const value = perms.every(perm => permissions.includes(perm));

    if (!value) throw createError({
        statusCode: 403,
        message: "You are not authorized to access this endpoint."
    })

    return session;
}

export async function getPermissions(event: H3Event): Promise<{ permissions: Permission[], session: UserSession }> {
    const session = await getUserSession(event);
    if (!session.user) return { permissions: [], session: session };

    const [result] = await db
        .select({ permissions: users.permissions })
        .from(users)
        .where(eq(users.hcaId, session.user.id));


    return {
        permissions: result?.permissions ?? [],
        session: session
    };
}

export async function hasPermissions(event: H3Event, perms: Permission[]): Promise<{ value: boolean, session: UserSession }> {
    const { permissions, session } = await getPermissions(event);
    return {
        value: perms.every(perm => permissions.includes(perm)),
        session: session
    };
}

const allUserColumns = getTableColumns(users);
export async function getDBUser<TColumns extends SelectedFields<any, any> = typeof allUserColumns>(event: H3Event, columns: TColumns = allUserColumns as unknown as TColumns) {
    const session = await requireUserSession(event);
    const privateUserColumnsMask = Object.fromEntries(
        Object.keys(columns).map(key => [key, true])
    ) as Record<keyof typeof columns, true>;

    const result = await db.query.users.findFirst({
        columns: privateUserColumnsMask,
        where: eq(users.hcaId, session.user.id),
        with: { addresses: true }
    })

    if (!result) {
        await clearUserSession(event);
        throw createError({
            statusCode: 401,
            message: "Session is no longer valid, please authenticate again.",
        });
    }

    return result;
}