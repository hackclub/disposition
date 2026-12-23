import { and, desc, eq, isNotNull, isNull } from "drizzle-orm";
import * as z from "zod";
import { projects, ships, users } from "~~/db/schema";

export default defineEventHandler(async event => {
    await requirePermissions(event, ["ships"]);
    const { user, status, withdrawn } = await getValidatedQuery(event, z.object({
        user: z.string().optional(),
        status: z.enum(["idle", "claimed", "accepted", "rejected"]).optional(),
        withdrawn: z.enum(["include", "only"]).optional(),
    }).parse);

    return db.select({
        id: ships.id,
        status: ships.status,
        changesRequested: ships.changesRequested,
        hackatimeSeconds: ships.hackatimeSeconds,
        overrideSeconds: ships.overrideSeconds,
        update: ships.update,
        withdrawnAt: ships.withdrawnAt,
        timestamp: ships.timestamp,
        project: { id: projects.id, title: projects.title },
        user: { hcaId: users.hcaId, username: users.username },
    })
        .from(ships)
        .innerJoin(projects, eq(projects.id, ships.project))
        .innerJoin(users, eq(users.hcaId, ships.user))
        .where(and(
            user ? eq(ships.user, user) : undefined,
            status ? eq(ships.status, status) : undefined,
            withdrawn === "only" ? isNotNull(ships.withdrawnAt) : withdrawn === "include" ? undefined : isNull(ships.withdrawnAt),
        ))
        .orderBy(desc(ships.timestamp));
})
