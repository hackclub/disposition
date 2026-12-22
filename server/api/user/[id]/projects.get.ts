import { desc, eq, getTableColumns } from "drizzle-orm";
import { devlogs, projects, ships, users } from "~~/db/schema";
import * as z from "zod";
import { getTotalSeconds, hideShipPii, privateProjectColumns, privateShipColumns, publicProjectColumns, publicShipColumns } from "~~/server/utils/project/project";
import { publicDevlogColumns } from "~~/server/utils/project/devlog";
import { getPermissions } from "~~/server/utils/user/permissions";

// same shape as GET /api/projects/:id, one per project
export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { permissions } = await getPermissions(event);
    const { id } = await getValidatedRouterParams(event, z.object({
        id: z.coerce.string().min(1).max(16),
    }).parse);
    const isOwner = session.user.id === id;

    const projectColumns = permissions.includes("projects") ? getTableColumns(projects) : (isOwner ? privateProjectColumns : publicProjectColumns);
    const projectsMask = Object.fromEntries(
        Object.keys(projectColumns).map(key => [key, true])
    ) as Record<keyof typeof projectColumns, true>;

    const devlogColumns = permissions.includes("devlogs") ? getTableColumns(devlogs) : publicDevlogColumns;
    const devlogsMask = Object.fromEntries(
        Object.keys(devlogColumns).map(key => [key, true])
    ) as Record<keyof typeof devlogColumns, true>;

    const shipColumns = permissions.includes("ships") ? getTableColumns(ships) : (isOwner ? privateShipColumns : publicShipColumns);
    const shipsMask = Object.fromEntries(
        Object.keys(shipColumns).map(key => [key, true])
    ) as Record<keyof typeof shipColumns, true>;

    const user = await db.query.users.findFirst({
        where: eq(users.hcaId, id),
        columns: { hcaId: true },
        with: {
            projects: {
                where: (projects, { isNull }) => isNull(projects.deletedAt),
                columns: projectsMask,
                orderBy: desc(projects.timestamp),
                with: {
                    author: { columns: { hcaId: true, slackId: true, username: true } },
                    devlogs: { columns: devlogsMask },
                    ships: {
                        where: (ships, { isNull }) => isNull(ships.withdrawnAt),
                        columns: shipsMask,
                    },
                },
            },
        },
    });

    if (!user) throw createError({
        statusCode: 404,
        message: "User not found"
    });

    return Promise.all(
        user.projects.map(async project => ({
            ...project,
            ships: project.ships.map(ship => hideShipPii(ship, permissions.includes("pii"))),
            hackatimeSeconds: await getTotalSeconds(project.id),
        }))
    );
});
