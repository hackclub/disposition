import { createHmac, timingSafeEqual } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { and, desc, eq, inArray, isNull, like, or, sql } from "drizzle-orm";
import { balanceEvents, projects, ships } from "~~/db/schema";
import { sendNotification } from "~~/server/utils/notification";
import { removeShipRecord, upsertShipRecord } from "~~/server/utils/external/airtable";
import { queueRunway, syncRunwayCurrency, syncRunwayProject } from "~~/server/utils/external/runway";
import { COINS_PER_HOUR } from "~~/shared/utils/currency";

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
    // the only place we log on purpose, so a delivery's whole story can be found by its id
    const log = (message: string, level: "log" | "warn" = "log") => console[level](`[ari] ${deliveryId ?? "(no delivery id)"}: ${message}`);
    if (!raw || !timestamp || !deliveryId || !signature) {
        log(`rejected (401), missing ${[!raw && "body", !timestamp && "timestamp", !deliveryId && "delivery id", !signature && "signature"].filter(Boolean).join(", ")}`, "warn");
        throw createError({
            statusCode: 401,
            message: "Missing Ari signature"
        });
    }

    const expected = createHmac("sha256", config.ari.outboundSecret)
        .update(`${timestamp}.${deliveryId}.`)
        .update(raw)
        .digest();
    const received = Buffer.from(signature, "hex");
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
        log("rejected (401), bad signature. check ARI_OUTBOUND_SECRET", "warn");
        throw createError({
            statusCode: 401,
            message: "Bad Ari signature"
        });
    }

    // ignore anything older than 5 mins
    const age = Date.now() / 1000 - Number(timestamp);
    if (!Number.isFinite(age) || Math.abs(age) > 300) {
        log(`rejected (401), timestamp ${timestamp} is ${Math.round(age)}s off`, "warn");
        throw createError({
            statusCode: 401,
            message: "Ari delivery is too old"
        });
    }

    const payload: {
        event: string,
        id: string,
        external_id: string,
        review?: NonNullable<typeof ships.$inferSelect["review"]>,
    } = JSON.parse(raw.toString("utf8"));
    // "send test event" button in ari
    if (payload.id === "TEST-0000") {
        log("test event, ignored");
        return { ok: true };
    }

    const result = ({
        "review.approved": { status: "accepted", title: "Accepted" },
        "review.rejected": { status: "rejected", title: "Rejected" },
        "review.changes": { status: "rejected", title: "Changes requested" },
        "review.reverted": { status: "idle", title: "Back in review" },
        "review.requeued": { status: "idle", title: "Back in review" },
    } as Record<string, { status: "accepted" | "rejected" | "idle", title: string }>)[payload.event];
    if (!result) {
        log(`${payload.event} for project ${payload.external_id}, ignored`);
        return { ok: true };
    }
    const { status, title } = result;

    const projectId = Number(payload.external_id);
    if (!Number.isSafeInteger(projectId) || projectId <= 0) {
        log(`rejected (422), ${payload.event} has external_id ${JSON.stringify(payload.external_id)}`, "warn");
        throw createError({
            statusCode: 422,
            message: `external_id ${JSON.stringify(payload.external_id)} isn't a project id`
        });
    }

    const [ship] = await db.select().from(ships)
        .where(and(eq(ships.project, projectId), isNull(ships.withdrawnAt)))
        .orderBy(desc(ships.timestamp))
        .limit(1);
    if (!ship) {
        log(`rejected (404), ${payload.event} but project ${projectId} has no ship that isn't withdrawn`, "warn");
        throw createError({
            statusCode: 404,
            message: "Ship not found"
        });
    }
    log(`${payload.event} for project ${projectId}, applying to its latest ship #${ship.id} (${ship.status})`);

    const approved = payload.event === "review.approved";
    const changesRequested = payload.event === "review.changes";
    const note = payload.review?.note_to_maker || null;
    const approvedSeconds = approved ? payload.review?.approved_seconds ?? 0 : 0;

    // 1. database. errors here fail the webhook so ari sends it again.
    // a redelivery with the same status still counts if ari's review differs from what we have
    let statusChanged = false;
    let updated = false;
    let delta = 0;
    if (ship.status !== status || ship.changesRequested !== changesRequested || (status !== "idle" && payload.review && !isDeepStrictEqual(ship.review, payload.review))) {
        const [project] = await db.select({ badges: projects.badges }).from(projects).where(eq(projects.id, ship.project));
        const platinum = !!project?.badges?.includes("platinum");

        ({ statusChanged, updated, delta } = await db.transaction(async tx => {
            // lock the ship so ari retrying at the same time can't pay out twice
            const [locked] = await tx.select({ status: ships.status, review: ships.review, overrideSeconds: ships.overrideSeconds, changesRequested: ships.changesRequested })
                .from(ships)
                .where(eq(ships.id, ship.id))
                .for("update");
            if (!locked) return { statusChanged: false, updated: false, delta: 0 };
            const statusChanged = locked.status !== status;
            if (!statusChanged && locked.changesRequested === changesRequested && isDeepStrictEqual(locked.review, payload.review)) return { statusChanged, updated: false, delta: 0 };

            await tx.update(ships).set({
                status,
                statusMessage: status === "idle" ? null : note,
                changesRequested,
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
                            `(automated) payout adjusted for ship #${ship.id}`,
                            `(automated) payout undone for ship #${ship.id}`,
                            `Ship #${ship.id}: approval undone`,
                        ]),
                        like(balanceEvents.description, `Ship #${ship.id}: approved (%`),
                    ),
                ));
            const paid = balance?.paid ?? 0;

            // platinum projects earn 1.25x
            const earned = Math.round(approvedSeconds / 3600 * COINS_PER_HOUR * (platinum ? 1.25 : 1));
            // never pay twice: un-approving takes back what went out, and an approval that already
            // paid only moves by the difference when the approved hours changed
            const [delta, description] = !approved ? [paid > 0 ? -paid : 0, "payout undone"]
                : paid <= 0 ? [earned, "payout"]
                : approvedSeconds !== locked.overrideSeconds ? [earned - paid, "payout adjusted"]
                : [0, ""];
            if (delta) await tx.insert(balanceEvents).values({
                user: ship.user,
                value: delta,
                description: `(automated) ${description} for ship #${ship.id}`,
                author: "system",
            });

            return { statusChanged, updated: true, delta };
        }));
    }
    log(updated
        ? `ship #${ship.id} ${ship.status} -> ${status}, ${approvedSeconds}s approved, balance ${delta >= 0 ? "+" : ""}${delta}`
        : `ship #${ship.id} already matches this review, nothing to update`);

    if (updated) queueRunway(async () => {
        await syncRunwayProject(ship.project, false, statusChanged && ship.status === "accepted" ? { shipId: ship.id, approvedAt: ship.reviewedAt ?? ship.timestamp } : undefined);
        await syncRunwayCurrency();
    });

    if (statusChanged) try {
        await sendNotification({
            title: `🚢 Ship #${ship.id}: ${title}`,
            description: note ?? (status === "idle"
                ? "A reviewer took another look at your ship, so it's back in the review queue."
                : "A reviewer has looked at your ship."),
            user: ship.user
        });
    } catch (err) {
        log(`ship #${ship.id} failed to send review notification: ${err}`, "warn");
    }

    // 2. airtable copies whatever the db has now. failures get saved on the ship and never undo step 1
    try {
        if (status === "accepted") {
            // a pure repeat only fills in a missing row, so edits made in airtable stay
            const missing = updated || !(await $fetch<{ records: unknown[] }>(config.airtable.url, {
                headers: { Authorization: `Bearer ${config.airtable.token}` },
                query: { filterByFormula: `{Disposition Ship ID} = '${ship.id}'`, maxRecords: 1 },
            })).records.length;
            if (missing) {
                await upsertShipRecord(ship.id);
                log(`ship #${ship.id} pushed to airtable`);
            } else log(`ship #${ship.id} already in airtable, left alone`);
        } else if (statusChanged && ship.status === "accepted") {
            await removeShipRecord(ship.id);
            log(`ship #${ship.id} removed from airtable`);
        }
    } catch (err: any) {
        log(`ship #${ship.id} failed to sync to airtable: ${err?.data?.error?.message ?? err?.message ?? err}`, "warn");
    }

    return { ok: true };
})
