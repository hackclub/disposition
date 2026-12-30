import { and, asc, eq, inArray, like, or, sql } from "drizzle-orm";
import { balanceEvents, projects, ships, shopItems, shopOrders, users } from "~~/db/schema";
import { db } from "~~/server/utils/db";
import { COINS_PER_USD } from "~~/shared/utils/currency";

const config = useRuntimeConfig();

const coinValue = 1 / COINS_PER_USD;
const slackIdPattern = /^[UW][A-Z0-9]{6,20}$/;
const payoutDescriptions = [
    /^\(automated\) payout (?:undone |adjusted )?for ship #(\d+)$/,
    /^Ship #(\d+): approval undone$/,
    /^Ship #(\d+): approved \(/,
];
const commitmentStatuses = {
    idle: "committed",
    claimed: "committed",
    fulfilled: "paid",
    cancelled: "cancelled",
} as const;

type RunwayResult = { ok: boolean, status: number, replayed: boolean };
type RunwayShip = Pick<typeof ships.$inferSelect, "id" | "user" | "status" | "statusMessage" | "overrideSeconds" | "hackatimeSeconds" | "reviewedAt" | "timestamp">;
type RunwayPayout = Pick<typeof balanceEvents.$inferSelect, "id" | "user" | "value" | "description" | "timestamp">;
type RunwayUnapproval = { shipId: number, approvedAt: Date };

async function call(method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: Record<string, unknown>, expected?: number): Promise<RunwayResult> {
    if (!config.runway.key) return { ok: false, status: 0, replayed: false };

    try {
        const url = (config.runway.url || "https://runway.alexradu.app/api/v1").replace(/\/+$/, "");
        const result = await $fetch<{ replayed?: boolean }>(`${url}${path}`, {
            method,
            body,
            headers: {
                Authorization: `Bearer ${config.runway.key}`,
                "Content-Type": "application/json"
            },
            timeout: 5000,
            retry: 1,
            retryDelay: 1000,
        });
        return { ok: true, status: 200, replayed: result?.replayed === true };
    } catch (err: any) {
        const status: number = err?.statusCode ?? 0;
        if (status !== expected) console.error(`[runway] ${method} ${path} failed (${status || "no response"}): ${err?.data?.error ?? err?.message ?? "unknown error"}`);
        return { ok: false, status, replayed: false };
    }
}

function payoutShipId(description: string) {
    for (const pattern of payoutDescriptions) {
        const match = pattern.exec(description);
        if (match) return Number(match[1]);
    }
    return null;
}

export function getRunwayEvents(projectId: number, project: Record<string, unknown>, projectShips: RunwayShip[], systemEvents: RunwayPayout[], backfill = false, unapproval?: RunwayUnapproval) {
    const shipsById = new Map(projectShips.map(ship => [ship.id, ship]));
    const payouts = systemEvents
        .filter(event => shipsById.get(payoutShipId(event.description) ?? 0)?.user === event.user)
        .sort((a, b) => a.id - b.id);

    const accepted = projectShips.filter(ship => ship.status === "accepted");
    const seconds = accepted.reduce((total, ship) => total + (ship.overrideSeconds ?? ship.hackatimeSeconds), 0);
    const coins = payouts.reduce((total, event) => total + event.value, 0);
    const lastEvent = payouts.at(-1);
    const lastPayout = payouts.findLast(event => event.value > 0);
    const lastUndone = payouts.findLast(event => event.value < 0);
    const undone = lastUndone && (!unapproval || lastUndone.timestamp >= unapproval.approvedAt) ? lastUndone : undefined;
    const recall = undone
        ? { shipId: payoutShipId(undone.description) ?? 0, key: `event_${undone.id}`, at: undone.timestamp }
        : unapproval && { shipId: unapproval.shipId, key: `ship_${unapproval.shipId}:${unapproval.approvedAt.getTime()}`, at: new Date() };

    const at = (date: Date) => backfill ? date.toISOString() : undefined;
    const events: Record<string, unknown>[] = [];

    if (seconds > 0) {
        const latest = accepted.reduce((a, b) => (b.reviewedAt ?? b.timestamp) > (a.reviewedAt ?? a.timestamp) ? b : a);
        events.push({
            type: "approved",
            project,
            seconds,
            key: `project_${projectId}:approved:ship_${latest.id}:${latest.reviewedAt?.getTime() ?? 0}:event_${lastEvent?.id ?? 0}`,
            at: at(latest.reviewedAt ?? lastPayout?.timestamp ?? latest.timestamp),
        });
        if (coins > 0 && lastEvent) events.push({
            type: "paid_out",
            project,
            seconds,
            coins,
            key: `project_${projectId}:paid_out:event_${lastEvent.id}`,
            at: at(lastEvent.timestamp),
        });
    } else if (!accepted.length && recall) {
        const ship = shipsById.get(recall.shipId);
        const reason = ship?.status === "rejected"
            ? `Rejected after approval${ship.statusMessage ? `: ${ship.statusMessage}` : ""}`
            : "Approval reverted, back in review";
        events.push({
            type: "recalled",
            project,
            reason: reason.slice(0, 1000),
            key: `project_${projectId}:recalled:${recall.key}`,
            at: at(recall.at),
        });
    }

    return events;
}

export async function syncRunwayProject(projectId: number, backfill = false, unapproval?: RunwayUnapproval) {
    const [row] = await db.select({ project: projects, author: users })
        .from(projects)
        .innerJoin(users, eq(users.hcaId, projects.author))
        .where(eq(projects.id, projectId));
    if (!row) return [];
    const { project, author } = row;

    const projectShips = await db.select().from(ships).where(eq(ships.project, projectId));
    if (!projectShips.length) return [];

    const systemEvents = await db.select().from(balanceEvents)
        .where(and(
            eq(balanceEvents.author, "system"),
            inArray(balanceEvents.user, [...new Set(projectShips.map(ship => ship.user))]),
            or(
                like(balanceEvents.description, "(automated) payout%for ship #%"),
                like(balanceEvents.description, "Ship #%: approv%"),
            ),
        ));

    const events = getRunwayEvents(projectId, {
        id: String(project.id),
        title: project.title.slice(0, 300),
        author: (`${author.firstName} ${author.lastName}`.trim() || author.username).slice(0, 200),
        url: (project.repository || `${config.public.baseUrl}/?project=${project.id}`).slice(0, 1000),
        slackId: slackIdPattern.test(author.slackId) ? author.slackId : undefined,
    }, projectShips, systemEvents, backfill, unapproval);

    const results: RunwayResult[] = [];
    for (const event of events) results.push(await call("POST", "/events", event));
    return results;
}

export async function syncRunwayOrder(orderId: number, statusOnly = false) {
    const [row] = await db.select({ order: shopOrders, item: shopItems, username: users.username, charged: balanceEvents.value })
        .from(shopOrders)
        .innerJoin(shopItems, eq(shopItems.id, shopOrders.item))
        .innerJoin(users, eq(users.hcaId, shopOrders.user))
        .leftJoin(balanceEvents, and(
            eq(balanceEvents.user, shopOrders.user),
            eq(balanceEvents.author, "system"),
            eq(balanceEvents.description, `Shop order ${orderId} (automated)`),
        ))
        .where(eq(shopOrders.id, orderId));
    if (!row) return [];
    const { order, item } = row;

    const coins = row.charged === null ? item.price : -row.charged;
    const amount = Math.round(coins * coinValue * 100) / 100;
    if (amount <= 0) return [];
    const id = `order_${order.id}`;
    const status = commitmentStatuses[order.status];

    if (statusOnly) {
        const patched = await call("PATCH", `/commitments/${encodeURIComponent(id)}`, { status }, 404);
        if (patched.status !== 404) return [patched];
    }

    return [await call("POST", "/commitments", {
        id,
        title: `${item.album}${item.artist ? ` by ${item.artist}` : ""} (${item.media}) for ${row.username}`.slice(0, 140),
        amount,
        kind: "shop",
        status,
        notes: `Disposition shop order #${order.id}: ${coins} coins at $${coinValue.toFixed(2)} each`,
    })];
}

export async function syncRunwayCurrency() {
    const balances = db.select({ balance: sql<number>`sum(${balanceEvents.value})`.as("balance") })
        .from(balanceEvents)
        .groupBy(balanceEvents.user)
        .as("balances");
    const [{ outstanding } = { outstanding: 0 }] = await db.select({
        outstanding: sql<number>`coalesce(sum(greatest(${balances.balance}, 0)), 0)::int`,
    }).from(balances);

    return [await call("PUT", "/currency", { outstanding, unitValue: coinValue })];
}

export async function syncRunway(backfill = false) {
    const sent = { events: [] as RunwayResult[], commitments: [] as RunwayResult[], currency: [] as RunwayResult[] };
    const down = (results: RunwayResult[]) => results.some(result => !result.ok && (result.status === 0 || result.status >= 500));

    const shippedProjects = await db.selectDistinct({ id: ships.project }).from(ships).orderBy(asc(ships.project));
    for (const { id } of shippedProjects) {
        const results = await syncRunwayProject(id, true);
        sent.events.push(...results);
        if (down(results)) return sent;
    }

    const orders = await db.select({ id: shopOrders.id }).from(shopOrders).orderBy(asc(shopOrders.id));
    for (const { id } of orders) {
        const results = await syncRunwayOrder(id, !backfill);
        sent.commitments.push(...results);
        if (down(results)) return sent;
    }

    sent.currency = await syncRunwayCurrency();
    return sent;
}

let queue: Promise<unknown> = Promise.resolve();
export function queueRunway(task: () => Promise<unknown>) {
    if (!config.runway.key) return;
    queue = queue.then(task).catch((err: any) => console.error("[runway] sync failed:", err?.message ?? err));
}
