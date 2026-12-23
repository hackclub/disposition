import assert from "node:assert/strict";
import { test } from "node:test";
import { projects, ships, users } from "../db/schema";
import { AIRTABLE_ERROR_HIDDEN, getLastShip, getSecondsSinceLastShip, hideShipPii } from "../server/utils/project/project";

const day = (n: number) => new Date(Date.UTC(2026, 11, n));
const launch = day(1);

const rows = new Map<unknown, unknown[]>();
const asked: Date[] = [];
Object.assign(globalThis, {
    db: { select: () => ({ from: (table: unknown) => ({ where: async () => rows.get(table) ?? [] }) }) },
    getLaunchDate: () => launch,
    // 8 hours were logged before the ship on the 13th and 38 minutes after it
    getProjectDetails: async (_token: string, _project: string, _slackId: string, since: Date) => {
        asked.push(since);
        return { total_seconds: since >= day(13) ? 2280 : 28800 + 2280 };
    },
});

function project(shipRows: ReturnType<typeof ship>[], hackatimeToken: string | null = "token") {
    rows.set(projects, [{ id: 16, author: "ana", hackatimeProjects: ["robot-arm"] }]);
    rows.set(users, [{ hcaId: "ana", slackId: "UANA", hackatimeToken }]);
    rows.set(ships, shipRows);
    asked.length = 0;
}

function ship(id: number, status: "idle" | "accepted" | "rejected", shipped: number, withdrawn = false) {
    return { id, status, timestamp: day(shipped), withdrawnAt: withdrawn ? day(shipped) : null };
}

test("a project that never shipped has no last ship", () => {
    assert.equal(getLastShip([]), undefined);
    assert.equal(getLastShip([], true), undefined);
});

test("a rejected ship is the last ship, but not the last accepted one", () => {
    const ships = [ship(1, "accepted", 1), ship(2, "rejected", 13)];

    assert.equal(getLastShip(ships)?.id, 2);
    assert.equal(getLastShip(ships, true)?.id, 1);
});

test("when the only ship was rejected, the next one counts its time from launch", () => {
    const ships = [ship(5, "rejected", 13)];

    assert.equal(getLastShip(ships)?.id, 5);
    assert.equal(getLastShip(ships, true), undefined);
});

test("several rejections in a row all roll over to the same accepted ship", () => {
    const ships = [ship(1, "accepted", 1), ship(2, "rejected", 5), ship(3, "rejected", 9)];

    assert.equal(getLastShip(ships)?.id, 3);
    assert.equal(getLastShip(ships, true)?.id, 1);
});

test("withdrawn ships never count, even when they are the newest or were accepted", () => {
    const ships = [ship(1, "accepted", 1), ship(2, "accepted", 5, true), ship(3, "idle", 9, true)];

    assert.equal(getLastShip(ships)?.id, 1);
    assert.equal(getLastShip(ships, true)?.id, 1);
    assert.equal(getLastShip([ship(4, "idle", 2, true)]), undefined);
});

test("the newest ship wins no matter what order the rows come back in", () => {
    const ships = [ship(3, "accepted", 9), ship(1, "accepted", 1), ship(4, "rejected", 12), ship(2, "accepted", 5)];

    assert.equal(getLastShip(ships)?.id, 4);
    assert.equal(getLastShip(ships, true)?.id, 3);
});

test("a resubmit after changes were requested is measured from that ship, but carries all the time nobody approved", async () => {
    project([ship(5, "rejected", 13)]);

    assert.equal(await getSecondsSinceLastShip(16), 2280);
    assert.equal(await getSecondsSinceLastShip(16, true), 28800 + 2280);
    assert.deepEqual(asked, [day(13), launch]);
});

test("time that was already approved is never counted again", async () => {
    project([ship(4, "accepted", 13), ship(5, "rejected", 14)]);

    assert.equal(await getSecondsSinceLastShip(16, true), 2280);
    assert.deepEqual(asked, [day(13)]);
});

test("without a hackatime token there is nothing to count", async () => {
    project([ship(5, "rejected", 13)], null);

    assert.equal(await getSecondsSinceLastShip(16), -1);
    assert.equal(await getSecondsSinceLastShip(16, true), -1);
    assert.deepEqual(asked, []);
});

test("the reviewer's email is only there with the pii permission", () => {
    const ship = { id: 1, review: { audit_note: "ok", reviewer: { email: "reviewer@example.com", slack_id: "U1" } } };
    assert.deepEqual(hideShipPii(ship, true), ship);
    assert.deepEqual(hideShipPii(ship, false), { id: 1, review: { audit_note: "ok", reviewer: { slack_id: "U1" } } });
    assert.deepEqual(hideShipPii({ id: 2 }, false), { id: 2 });
});

test("airtable's error is replaced without the pii permission", () => {
    const ship = { id: 1, airtableError: 'Cannot parse value "2010-01-01" for field Birthday' };
    assert.deepEqual(hideShipPii(ship, true), ship);
    assert.deepEqual(hideShipPii(ship, false), { id: 1, airtableError: AIRTABLE_ERROR_HIDDEN });
    assert.deepEqual(hideShipPii({ id: 1, airtableError: null }, false), { id: 1, airtableError: null });
});
