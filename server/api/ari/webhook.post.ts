import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, isNull } from "drizzle-orm";
import { balanceEvents, projects, ships } from "~~/db/schema";
import { sendNotification } from "~~/server/utils/notification";
import { removeShipRecord, upsertShipRecord } from "~~/server/utils/external/airtable";

// ari webhook :)
export default defineEventHandler(async event => {
    const config = useRuntimeConfig();
    if (!config.ari.outboundSecret) throw createError({
        statusCode: 500,
        message: "Ari isn't configured on this server (ARI_OUTBOUND_SECRET is missing)."
    });

    const raw = await readRawBody(event, false);
    const timestamp = getHeader(event, "x-ari-timestamp");
    const deliveryId = getHeader(event, "x-ari-delivery-id");
    const signature = getHeader(event, "x-ari-signature");
    if (!raw || !timestamp || !deliveryId || !signature) throw createError({
        statusCode: 401,
        message: "Missing Ari signature"
    });

    const expected = createHmac("sha256", config.ari.outboundSecret)
        .update(`${timestamp}.${deliveryId}.`)
        .update(raw)
        .digest();
    const received = Buffer.from(signature, "hex");
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) throw createError({
        statusCode: 401,
        message: "Bad Ari signature"
    });

    // ignore anything older than 5 mins
    const age = Date.now() / 1000 - Number(timestamp);
    if (!Number.isFinite(age) || Math.abs(age) > 300) throw createError({
        statusCode: 401,
        message: "Ari delivery is too old"
    });

    const payload: {
        event: string,
        id: string,
        external_id: string,
        review?: {
            approved_seconds?: number,
            note_to_maker?: string,
            justification?: { deflation_reason?: string },
        },
    } = JSON.parse(raw.toString("utf8"));
    // "send test event" button in ari
    if (payload.id === "TEST-0000") return { ok: true };

    const result = ({
        "review.approved": { status: "accepted", title: "Accepted" },
        "review.rejected": { status: "rejected", title: "Rejected" },
        "review.changes": { status: "rejected", title: "Changes requested" },
        "review.reverted": { status: "idle", title: "Back in review" },
        "review.requeued": { status: "idle", title: "Back in review" },
    } as Record<string, { status: "accepted" | "rejected" | "idle", title: string }>)[payload.event];
    if (!result) return { ok: true };
    const { status, title } = result;

    const projectId = Number(payload.external_id);
    if (!Number.isSafeInteger(projectId) || projectId <= 0) throw createError({
        statusCode: 422,
        message: `external_id ${JSON.stringify(payload.external_id)} isn't a project id`
    });

    const [ship] = await db.select().from(ships)
        .where(and(eq(ships.project, projectId), isNull(ships.withdrawnAt)))
        .orderBy(desc(ships.timestamp))
        .limit(1);
    if (!ship) throw createError({
        statusCode: 404,
        message: "Ship not found"
    });
    
    if (ship.status === status) {
        // repeat approval: payout already happened, but airtable may have failed the first time
        if (payload.event === "review.approved") try {
            const { records } = await $fetch<{ records: unknown[] }>(config.airtable.url, {
                headers: { Authorization: `Bearer ${config.airtable.token}` },
                query: { filterByFormula: `{Disposition Ship ID} = '${ship.id}'`, maxRecords: 1 },
            });
            if (!records.length) await upsertShipRecord(ship.id);
        } catch (err) {
            console.error(`[airtable] failed to sync ship #${ship.id}:`, err);
        }
        return { ok: true };
    }

    const approved = payload.event === "review.approved";
    const note = payload.review?.note_to_maker || null;
    const approvedSeconds = approved ? payload.review?.approved_seconds ?? 0 : 0;

    const [project] = await db.select({ badges: projects.badges }).from(projects).where(eq(projects.id, ship.project));
    const platinum = !!project?.badges?.includes("platinum");

    await db.transaction(async tx => {
        await tx.update(ships).set({
            status,
            statusMessage: status === "idle" ? null : note,
            overrideSeconds: approved ? approvedSeconds : null,
            overrideReason: approved ? payload.review?.justification?.deflation_reason ?? null : null,
        }).where(eq(ships.id, ship.id));

        // refund the last payout as-is, the platinum badge may have changed since
        const [lastPayout] = ship.status === "accepted" ? await tx.select({ value: balanceEvents.value })
            .from(balanceEvents)
            .where(and(
                eq(balanceEvents.user, ship.user),
                eq(balanceEvents.author, "system"),
                eq(balanceEvents.description, `(automated) payout for ship #${ship.id}`),
            ))
            .orderBy(desc(balanceEvents.timestamp))
            .limit(1) : [];
        
        // ships paid before this description existed never had a multiplier
        const paid = ship.status === "accepted" ? lastPayout?.value ?? Math.round((ship.overrideSeconds ?? 0) / 3600 * 25) : 0;
        if (paid) await tx.insert(balanceEvents).values({
            user: ship.user,
            value: -paid,
            description: `(automated) payout undone for ship #${ship.id}`,
            author: "system",
        });

        // 25 coins an hour, 1.25x for platinum projects
        const earned = Math.round(approvedSeconds / 3600 * 25 * (platinum ? 1.25 : 1));
        if (earned) await tx.insert(balanceEvents).values({
            user: ship.user,
            value: earned,
            description: `(automated) payout for ship #${ship.id}`,
            author: "system",
        });
    });

    try {
        await sendNotification({
            title: `🚢 Ship #${ship.id}: ${title}`,
            description: note ?? (status === "idle"
                ? "A reviewer took another look at your ship, so it's back in the review queue."
                : "A reviewer has looked at your ship."),
            user: ship.user
        });
    } catch (err) {
        console.error("[ari] failed to send review notification:", err);
    }
    
    try {
        if (approved) await upsertShipRecord(ship.id);
        else if (ship.status === "accepted") await removeShipRecord(ship.id);
    } catch (err) {
        console.error(`[airtable] failed to sync ship #${ship.id}:`, err);
    }

    return { ok: true };
})
