import { eq, and, isNull, getTableColumns } from "drizzle-orm";
import * as z from "zod";
import { projects, devlogs, ships } from "~~/db/schema";
import { getTotalSeconds, hideShipPii, publicProjectColumns, publicShipColumns } from "~~/server/utils/project/project";
import { getPermissions } from "~~/server/utils/user/permissions"

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { permissions } = await getPermissions(event);
    const admin = permissions.includes("projects");
    const shipAdmin = permissions.includes("ships");

    const { id } = await getValidatedRouterParams(event, z.object({
        id: z.coerce.number().int().positive(),
    }).parse);

    // hackatimeProjects is owner-only, but we only know the owner after the query, so fetch it and strip it below
    const columns = admin ? getTableColumns(projects) : { ...publicProjectColumns, hackatimeProjects: projects.hackatimeProjects }
    const devlogColumns = admin ? getTableColumns(devlogs) : publicDevlogColumns
    const shipColumns = shipAdmin ? getTableColumns(ships) : publicShipColumns

    const mask = Object.fromEntries(
        Object.keys(columns).map(key => [key, true])
    ) as Record<keyof typeof columns, true>;

    const devlogsMask = Object.fromEntries(
        Object.keys(devlogColumns).map(key => [key, true])
    ) as Record<keyof typeof devlogColumns, true>;

    const shipsMask = Object.fromEntries(
        Object.keys(shipColumns).map(key => [key, true])
    ) as Record<keyof typeof shipColumns, true>

    const project = await db.query.projects.findFirst({
        columns: mask,
        // admins can still look at deleted projects
        where: and(
            eq(projects.id, id),
            admin ? undefined : isNull(projects.deletedAt)
        ),
        with: {
            author: { columns: { hcaId: true, slackId: true, username: true } },
            devlogs: { columns: devlogsMask },
            ships: {
                // ship admins also see withdrawn ships
                where: (ships, { isNull }) => shipAdmin ? undefined : isNull(ships.withdrawnAt),
                columns: shipsMask
            },
        },
    })

    if (!project) throw createError({
        statusCode: 404,
        message: "Project not found"
    })

    const { hackatimeProjects, ...rest } = project;
    const canSeePrivate = admin || session.user.id === project.author.hcaId;

    return {
        ...rest,
        ships: rest.ships.map(ship => hideShipPii(ship, permissions.includes("pii"))),
        ...(canSeePrivate && { hackatimeProjects }),
        hackatimeSeconds: await getTotalSeconds(id)
    }
})