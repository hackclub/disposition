import * as z from "zod";
import { desc, eq, getTableColumns, and, gt, isNull } from "drizzle-orm";
import { projects, ships, users, devlogs, projectBadge, projectType } from "~~/db/schema";

function getPublicProjectColumns() {
    const { deletedAt, hackatimeProjects, ...publicProjectColumns } = getTableColumns(projects);
    return publicProjectColumns;
}

function getPrivateProjectColumns() {
    const { deletedAt, ...privateProjectColumns } = getTableColumns(projects);
    return privateProjectColumns;
}

export const publicProjectColumns = getPublicProjectColumns()
export const privateProjectColumns = getPrivateProjectColumns();

const optionalLink = z.string().trim()
    .transform(value => value || null)
    .pipe(z.url({ protocol: /^https?$/, message: "Must be an http(s) URL" }).nullable())
    .optional();

// modelled after the project setup wizard thing. i don't ask for a demo url on new project because that would be stupid
// same applies to the ai declaration and update declaration
export const ProjectPostBody = z.object({
    title: z.string().min(1),
    description: z.string().min(1),
    type: z.enum(projectType.enumValues).default("software"),

    // banner: z.instanceof(File).optional(),
    // icon: z.instanceof(File).optional(),
    repository: optionalLink,
    // demo: z.string().optional(),
    hackatimeProjects: z.array(z.string()).optional(),
})

const PRIVATE_HOST = /^(localhost|127\.|0\.0\.0\.0|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/i;

export async function assertGitRepository(url: string) {
    if (PRIVATE_HOST.test(new URL(url).hostname)) throw createError({
        statusCode: 400,
        message: "Repository URL must be public"
    });

    try {
        const body = await $fetch<string>(`${url.replace(/\/+$/, "")}/info/refs?service=git-upload-pack`, {
            responseType: "text",
            timeout: 5000,
        });
        if (!body.includes("# service=git-upload-pack")) throw new Error();
    } catch {
        throw createError({
            statusCode: 400,
            message: "Repository URL must point to a public git repository"
        });
    }
}

export const ProjectPatchBody = z.object({
    title: z.string().trim().min(1).optional(),
    description: z.string().trim().min(1).optional(),

    // missing = leave alone, a File replaces it, null ("" over form data) clears it
    banner: z.union([z.instanceof(File), z.literal("").transform(() => null)]).nullable().optional(),
    icon: z.union([z.instanceof(File), z.literal("").transform(() => null)]).nullable().optional(),
    repository: optionalLink,
    demo: optionalLink,
    // an empty form value is how the client says "unlink everything", so drop blanks
    hackatimeProjects: z.array(z.string()).transform(list => list.filter(Boolean)).optional(),

    ai: z.stringbool().optional(),
    aiDeclaration: z.string().optional(),

    update: z.stringbool().optional(),
    updateDeclaration: z.string().optional(),
})

export const ProjectAdminPatchBody = z.object({
    // repeated form key, one entry per badge. a lone "" means "remove every badge", same trick as hackatimeProjects
    badges: z.array(z.union([z.enum(projectBadge.enumValues), z.literal("")]))
        .transform(list => [...new Set(list.filter(badge => badge !== ""))])
        .optional(),
})

// ships // 
// the ship a new one picks up from. withdrawn ships never count, and with acceptedOnly neither do rejected ones:
// their time was never approved, so the ship after them has to carry it
export function getLastShip<T extends Pick<typeof ships.$inferSelect, "status" | "timestamp" | "withdrawnAt">>(projectShips: T[], acceptedOnly = false): T | undefined {
    return projectShips
        .filter(ship => !ship.withdrawnAt && (!acceptedOnly || ship.status === "accepted"))
        .reduce<T | undefined>((last, ship) => !last || ship.timestamp > last.timestamp ? ship : last, undefined);
}

export async function getSecondsSinceLastShip(id: number, acceptedOnly = false): Promise<number> {
    const [project] = await db.select().from(projects).where(and(eq(projects.id, id), isNull(projects.deletedAt)));
    if (!project) return -1;

    const [author] = await db.select().from(users).where(eq(users.hcaId, project.author));
    if (!author) return -1;
    if (!author.hackatimeToken) return -1;

    const lastShip = getLastShip(await db.select().from(ships).where(eq(ships.project, id)), acceptedOnly);
    const since = lastShip ? lastShip.timestamp : getLaunchDate();

    const details = await Promise.all(project.hackatimeProjects.map(hackatimeProject =>
        getProjectDetails(author.hackatimeToken!, hackatimeProject, author.slackId, since)
    ));
    const seconds = details.reduce((total, d) => total + (d?.total_seconds ?? 0), 0);

    return seconds;
}

export async function getTotalSeconds(id: number): Promise<number> {
    const [project] = await db.select().from(projects).where(and(eq(projects.id, id), isNull(projects.deletedAt)));
    if (!project) return -1;

    const [author] = await db.select().from(users).where(eq(users.hcaId, project.author));
    if (!author) return -1;
    if (!author.hackatimeToken) return -1;
    const since = getLaunchDate();

    const details = await Promise.all(project.hackatimeProjects.map(hackatimeProject =>
        getProjectDetails(author.hackatimeToken!, hackatimeProject, author.slackId, since)
    ));
    const seconds = details.reduce((total, d) => total + (d?.total_seconds ?? 0), 0);

    return seconds;
}

// export async function getSecondsSinceLastDevlog(id: number): Promise<number> {
//     const [project] = await db.select().from(projects).where(eq(projects.id, id));
//     if (!project) return -1;

//     const [author] = await db.select().from(users).where(eq(users.hcaId, project.author));
//     if (!author) return -1;
//     if (!author.hackatimeToken) return -1;

//     const [lastDevlog] = await db.select().from(devlogs).where(eq(devlogs.project, id)).orderBy(desc(devlogs.timestamp));
//     let since: Date;
//     if (!lastDevlog) since = config.public.startDate;
//     else since = lastDevlog.timestamp;

//     let seconds: number = 0;
//     project.hackatimeProjects.forEach(async hackatimeProject => {
//         const details = await getProjectDetails(author.hackatimeToken!, hackatimeProject, author.slackId, since);
//         seconds += details.total_seconds
//     })

//     return seconds;
// }

function getPublicShipColumns() {
    const { hackatimeProjects, statusMessage, reviewerNote, overrideSeconds, overrideReason, internalMessage, ai, aiDeclaration, update, updateDeclaration, withdrawnAt, review, reviewedAt, airtableRecordId, airtableSyncedAt, airtableError, ...publicShipColumns } = getTableColumns(ships);
    return publicShipColumns
}

function getPrivateShipColumns() {
    const { internalMessage, overrideSeconds, overrideReason, withdrawnAt, review, airtableRecordId, airtableSyncedAt, airtableError, ...privateShipColumns } = getTableColumns(ships);
    return privateShipColumns
}

export const publicShipColumns = getPublicShipColumns()
export const privateShipColumns = getPrivateShipColumns()

export const AIRTABLE_ERROR_HIDDEN = "Airtable sync failed, someone with the pii permission can see why";

// ari's review has the reviewer's email in it, and airtable's errors can quote the address or birthday we sent
export function hideShipPii<T extends object>(ship: T, pii: boolean): T {
    if (pii) return ship;
    const { review, airtableError } = ship as Partial<typeof ships.$inferSelect>;
    return {
        ...ship,
        ...(review?.reviewer && { review: { ...review, reviewer: { slack_id: review.reviewer.slack_id } } }),
        ...(airtableError && { airtableError: AIRTABLE_ERROR_HIDDEN }),
    };
}

export const ShipPostBody = z.object({
    project: z.coerce.number().int().min(1),
    description: z.string().trim().min(1),
    attachments: z.instanceof(File).array().min(1),
    reviewerNote: z.string().optional(),

    ai: z.stringbool().default(false),
    aiDeclaration: z.string().optional(),

    update: z.stringbool().default(false),
    updateDeclaration: z.string().optional()
})

// export const ShipAdminPatchBody = z.object({
//     overrideHours: z.number().optional(),
//     overrideReason: z.string().optional(),
//     internalMessage: z.string().optional(),
//     statusMessage: z.string(),
// }) // handled by ari