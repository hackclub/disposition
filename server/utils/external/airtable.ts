import { and, desc, eq, isNull, lt } from "drizzle-orm";
import { addresses, projects, ships, users } from "~~/db/schema";
import { db } from "~~/server/utils/db";
import { getLaunchDate } from "~~/server/utils/external/hackatime";

const config = useRuntimeConfig();
const SHIP_ID_FIELD = "Disposition Ship ID";
const SUBMITTED_FIELD = "Automation - Submit to Unified YSWS";

function configured() {
    if (!config.airtable.token || !config.airtable.url) {
        console.warn("[airtable] AIRTABLE_TOKEN / AIRTABLE_URL missing, skipping sync");
        return false;
    }
    return true;
}

const headers = () => ({ Authorization: `Bearer ${config.airtable.token}` });

// 7/20/2026, the format the hackatime justification field asks for
const usDate = (date: Date) => `${date.getUTCMonth() + 1}/${date.getUTCDate()}/${date.getUTCFullYear()}`;

// "https://github.com/someone/repo" -> "someone"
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
    if (!configured()) return;

    const [row] = await db.select({ ship: ships, project: projects, author: users })
        .from(ships)
        .innerJoin(projects, eq(projects.id, ships.project))
        .innerJoin(users, eq(users.hcaId, ships.user))
        .where(eq(ships.id, shipId));
    if (!row) return;
    const { ship, project, author } = row;

    const userAddresses = await db.select().from(addresses).where(eq(addresses.user, author.hcaId));
    const address = userAddresses.find(a => a.primary) ?? userAddresses[0];

    const [previous] = await db.select({ timestamp: ships.timestamp }).from(ships)
        .where(and(eq(ships.project, ship.project), isNull(ships.withdrawnAt), lt(ships.timestamp, ship.timestamp)))
        .orderBy(desc(ships.timestamp))
        .limit(1);
    const range = `${usDate(previous?.timestamp ?? getLaunchDate())}-${usDate(ship.timestamp)}`;

    const fields: Record<string, unknown> = {
        [SHIP_ID_FIELD]: String(ship.id),
        "Code URL": project.repository,
        "Playable URL": project.demo,
        "First Name": author.legalFirstName ?? address?.firstName ?? author.firstName,
        "Last Name": author.legalLastName ?? address?.lastName ?? author.lastName,
        "Email": author.email,
        // airtable downloads the file from this url, so it has to be publicly reachable
        "Screenshot": project.banner ? [{ url: `${config.public.baseUrl}/images/${project.banner}` }] : [],
        "Description": project.description,
        "GitHub Username": githubUsername(project.repository),
        "Address (Line 1)": address?.line1 ?? null,
        "Address (Line 2)": address?.line2 ?? null,
        "City": address?.city ?? null,
        "State / Province": address?.state ?? null,
        "Country": address ? countryName(address.country) : null,
        "ZIP / Postal Code": address?.postalCode ?? null,
        "Birthday": author.birthday?.slice(0, 10) ?? null, // stored as "YYYY-MM-DD 00:00:00"
        "Optional - Override Hours Spent": ship.overrideSeconds === null ? null : Math.round(ship.overrideSeconds / 36) / 100,
        "Justification - Hackatime Project Name(s) + Date Range(s)": ship.hackatimeProjects.map(name => `${name} ${range}`).join(", "),
        "Justification - Submitter Hackatime ID": author.slackId, // hackatime looks people up by slack id, we don't store the numeric one
        "Justification - Deflation Justification": ship.overrideReason,
        // update ships reuse the code url, which the unified db flags as a duplicate
        "Optional - Override Duplicate Justification": ship.update ? `Update to a previous Disposition ship: ${ship.updateDeclaration ?? ""}` : null,
    };

    return $fetch(config.airtable.url, {
        method: "PATCH",
        headers: headers(),
        body: {
            performUpsert: { fieldsToMergeOn: [SHIP_ID_FIELD] },
            typecast: true,
            records: [{ fields }],
        },
    });
}

// takes an un-approved ship back out, unless it's already been sent to the unified db
export async function removeShipRecord(shipId: number) {
    if (!configured()) return;

    // &'' so this works whether the id field is text or number
    const { records } = await $fetch<{ records: { id: string, fields: Record<string, unknown> }[] }>(config.airtable.url, {
        headers: headers(),
        query: { filterByFormula: `{${SHIP_ID_FIELD}}&'' = '${shipId}'` },
    });

    for (const record of records) {
        if (record.fields[SUBMITTED_FIELD]) {
            console.warn(`[airtable] ship #${shipId} was un-approved but already submitted to unified, leaving record ${record.id}`);
            continue;
        }
        await $fetch(`${config.airtable.url}/${record.id}`, { method: "DELETE", headers: headers() });
    }
}
