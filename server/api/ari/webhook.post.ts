import { createHmac, timingSafeEqual } from "node:crypto";
import { and, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { balanceEvents, projects, ships } from "~~/db/schema";
import { sendNotification } from "~~/server/utils/notification";
import { removeShipRecord, upsertShipRecord } from "~~/server/utils/external/airtable";
import { queueRunway, syncRunwayCurrency, syncRunwayProject } from "~~/server/utils/external/runway";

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
        review?: NonNullable<typeof ships.$inferSelect["review"]>,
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
    
    const approved = payload.event === "review.approved";
    const note = payload.review?.note_to_maker || null;
    const approvedSeconds = approved ? payload.review?.approved_seconds ?? 0 : 0;

    // 1. database. errors here fail the webhook so ari sends it again
    let changed = false;
    if (ship.status !== status) {
        const [project] = await db.select({ badges: projects.badges }).from(projects).where(eq(projects.id, ship.project));
        const platinum = !!project?.badges?.includes("platinum");

        changed = await db.transaction(async tx => {
            // lock the ship so ari retrying at the same time can't pay out twice
            const [locked] = await tx.select({ status: ships.status }).from(ships).where(eq(ships.id, ship.id)).for("update");
            if (locked?.status === status) return false;

            await tx.update(ships).set({
                status,
                statusMessage: status === "idle" ? null : note,
                overrideSeconds: approved ? approvedSeconds : null,
                overrideReason: approved ? payload.review?.justification?.deflation_reason ?? null : null,
                review: payload.review ?? null,
                reviewedAt: status === "idle" ? null : new Date(),
            }).where(eq(ships.id, ship.id));

            // what this ship has paid out so far, including the "Ship #id: ..." descriptions from before
            const [balance] = await tx.select({ paid: sql<number>`coalesce(sum(${balanceEvents.value}), 0)::int` })
                .from(balanceEvents)
                .where(and(
                    eq(balanceEvents.user, ship.user),
                    eq(balanceEvents.author, "system"),
                    or(
                        inArray(balanceEvents.description, [
                            `(automated) payout for ship #${ship.id}`,
                            `(automated) payout undone for ship #${ship.id}`,
                            `Ship #${ship.id}: approval undone`,
                        ]),
                        like(balanceEvents.description, `Ship #${ship.id}: approved (%`),
                    ),
                ));
            const paid = balance?.paid ?? 0;

            if (!approved && paid > 0) await tx.insert(balanceEvents).values({
                user: ship.user,
                value: -paid,
                description: `(automated) payout undone for ship #${ship.id}`,
                author: "system",
            });

            if (approved && paid > 0) console.warn(`[ari] ship #${ship.id} was approved again but already has ${paid} coins paid out, not paying again`);

            // 25 coins an hour, 1.25x for platinum projects
            const earned = Math.round(approvedSeconds / 3600 * 25 * (platinum ? 1.25 : 1));
            if (approved && paid <= 0 && earned) await tx.insert(balanceEvents).values({
                user: ship.user,
                value: earned,
                description: `(automated) payout for ship #${ship.id}`,
                author: "system",
            });

            return true;
        });
    } else if (status !== "idle" && !ship.review && payload.review) {
        // repeat delivery for a ship decided before reviews were stored
        await db.update(ships).set({ review: payload.review, reviewedAt: new Date() }).where(eq(ships.id, ship.id));
    }

    if (changed) queueRunway(async () => {
        await syncRunwayProject(ship.project, false, ship.status === "accepted" ? { shipId: ship.id, approvedAt: ship.reviewedAt ?? ship.timestamp } : undefined);
        await syncRunwayCurrency();
    });

    if (changed) try {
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

    // 2. airtable copies whatever the db has now. failures get saved on the ship and never undo step 1
    try {
        if (status === "accepted") {
            // repeat deliveries only fill in a missing row, so edits made in airtable stay
            const missing = changed || !(await $fetch<{ records: unknown[] }>(config.airtable.url, {
                headers: { Authorization: `Bearer ${config.airtable.token}` },
                query: { filterByFormula: `{Disposition Ship ID} = '${ship.id}'`, maxRecords: 1 },
            })).records.length;
            if (missing) await upsertShipRecord(ship.id);
        } else if (changed && ship.status === "accepted") await removeShipRecord(ship.id);
    } catch (err) {
        console.error(`[airtable] failed to sync ship #${ship.id}:`, err);
    }

    return { ok: true };
})
