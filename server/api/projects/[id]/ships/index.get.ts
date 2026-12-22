import { getTableColumns, eq, isNull, and } from "drizzle-orm";
import { ships, projects } from "~~/db/schema";
import { hideShipPii } from "~~/server/utils/project/project";
import * as z from "zod";
import { hasPermissions, requirePermissions } from "~~/server/utils/user/permissions";

export default defineEventHandler(async event => {
    await requirePermissions(event, ["ships"]);
    const { value: pii } = await hasPermissions(event, ["pii"]);
    const { user } = await getValidatedQuery(event, z.object({
        user: z.string().optional(),
    }).parse);

    const result = await db
        .select({ ...getTableColumns(ships), project: projects })
        .from(ships)
        .innerJoin(projects, eq(ships.project, projects.id))
        .where(and(
            isNull(ships.withdrawnAt),
            user ? eq(projects.author, user) : undefined,
        ));

    return result.map(ship => hideShipPii(ship, pii));
})