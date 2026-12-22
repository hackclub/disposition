import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { addresses, projects, ships, users } from "~~/db/schema";
import { db } from "~~/server/utils/db";
import { getLaunchDate } from "~~/server/utils/external/hackatime";
const config = useRuntimeConfig();

const headers = () => ({ Authorization: `Bearer ${config.airtable.token}` });
const usDate = (date: Date) => `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()}`;
function githubUsername(url: string | null) {
    if (!url) return null;
    try {
        const { hostname, pathname } = new URL(url);
        if (hostname !== "github.com" && hostname !== "www.github.com") return null;
        return pathname.split("/").filter(Boolean)[0] ?? null;
    } catch {
        return null;
    }
}

const regionNames = new Intl.DisplayNames(["en"], { type: "region" });
function countryName(code: string) {
    try {
        return regionNames.of(code.toUpperCase()) ?? code;
    } catch {
        return code;
    }
}

export async function upsertShipRecord(shipId: number) {
    try {
        if (!config.airtable.token || !config.airtable.url) throw createError({
            message: "dumbass you didnt configure the airtable env vars"
        });

        const [row] = await db.select({ ship: ships, project: projects, author: users })
            .from(ships)
            .innerJoin(projects, eq(projects.id, ships.project))
            .innerJoin(users, eq(users.hcaId, ships.user))
            .where(eq(ships.id, shipId));
        if (!row) return;
        const { ship, project, author } = row;
        const justification = ship.review?.justification;

        const userAddresses = await db.select().from(addresses).where(eq(addresses.user, author.hcaId));
        const address = userAddresses.find(a => a.primary) ?? userAddresses[0];

        if(!address) throw createError({
            message: "user doesn't have an address"
        });
        if(!author.legalFirstName || !author.legalLastName) throw createError({
            message: "user doesn't have a name i guess"
        });

        // ari sends the real evidence window, this is only for ships it didn't send one for
        let hackatimeRanges = justification?.hackatime_projects;
        if (!hackatimeRanges) {
            const [previous] = await db.select({ timestamp: ships.timestamp }).from(ships)
                .where(and(eq(ships.project, ship.project), eq(ships.status, "accepted"), isNull(ships.withdrawnAt), lt(ships.timestamp, ship.timestamp)))
                .orderBy(desc(ships.timestamp))
                .limit(1);
            const range = `${usDate(previous?.timestamp ?? getLaunchDate())}-${usDate(ship.timestamp)}`;
            hackatimeRanges = ship.hackatimeProjects.map(name => `${name} ${range}`).join(", ");
        }

        // the ship's first image, the banner only for older ships that were shipped without one
        const screenshot = ship.attachments.find(pathname => /\.(png|jpe?g|webp)$/i.test(pathname)) ?? project.banner;

        const fields: Record<string, unknown> = {
            "Disposition Ship ID": String(ship.id),
            "Code URL": project.repository,
            "Playable URL": project.demo ?? project.repository,
            "First Name": author.legalFirstName ?? address?.firstName ?? author.firstName,
            "Last Name": author.legalLastName ?? address?.lastName ?? author.lastName,
            "Email": author.email,
            
            "Screenshot": screenshot ? [{ url: `${config.public.baseUrl}/images/${screenshot}` }] : [],
            "Description": project.description,
            "GitHub Username": githubUsername(project.repository),

            // pii :3
            "Address (Line 1)": address?.line1 ?? null,
            "Address (Line 2)": address?.line2 ?? null,
            "City": address?.city ?? null,
            "State / Province": address?.state ?? null,
            "Country": address ? countryName(address.country) : null,
            "ZIP / Postal Code": address?.postalCode ?? null,
            "Birthday": author.birthday?.slice(0, 10) ?? null,

            "Optional - Override Hours Spent": ship.overrideSeconds === null ? null : Math.round(ship.overrideSeconds / 36) / 100,
            "Justification - Hackatime Project Name(s) + Date Range(s)": hackatimeRanges,
            "Justification - Submitter Hackatime ID": justification?.hackatime_user_id ?? author.hackatimeId,
            "Justification - Lapse Links, comma-separated": justification?.lapse_links ?? null,
            "Justification - Specific Technical Features": justification?.technical_features ?? null,
            "Justification - Deflation Justification": justification?.deflation_reason ?? ship.overrideReason,
            "Justification - Additional Justification": ship.review?.audit_note || null,
            // update ships reuse the code url, which the unified db flags as a duplicate
            "Optional - Override Duplicate Justification": ship.update ? `Update to a previous Disposition ship: ${ship.updateDeclaration ?? ""}` : null,
        };

        const { records } = await $fetch<{ records: { id: string }[] }>(config.airtable.url, {
            method: "PATCH",
            headers: headers(),
            body: {
                performUpsert: { fieldsToMergeOn: ["Disposition Ship ID"] },
                typecast: true,
                records: [{ fields }],
            },
        });

        await db.update(ships)
            .set({ airtableRecordId: records[0]?.id ?? null, airtableSyncedAt: new Date(), airtableError: null })
            .where(eq(ships.id, shipId));
    } catch (err: any) {
        // airtable puts its reason in the body
        await db.update(ships)
            .set({ airtableError: err?.data?.error?.message ?? err?.message ?? String(err) })
            .where(eq(ships.id, shipId));
        throw err;
    }
}

// takes an un-approved ship back out, unless it's already been sent to the unified db
export async function removeShipRecord(shipId: number) {
    if (!config.airtable.token || !config.airtable.url) return;

    // &'' so this works whether the id field is text or number
    const { records } = await $fetch<{ records: { id: string, fields: Record<string, unknown> }[] }>(config.airtable.url, {
        headers: headers(),
        query: { filterByFormula: `{${"Disposition Ship ID"}}&'' = '${shipId}'` },
    });

    for (const record of records) {
        if (record.fields["Automation - Submit to Unified YSWS"]) {
            console.warn(`[airtable] ship #${shipId} was un-approved but already submitted to unified, leaving record ${record.id}`);
            continue;
        }
        await $fetch(`${config.airtable.url}/${record.id}`, { method: "DELETE", headers: headers() });
        await db.update(ships).set({ airtableRecordId: null, airtableSyncedAt: null }).where(eq(ships.id, shipId));
    }
}
