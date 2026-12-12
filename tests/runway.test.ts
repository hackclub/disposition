import assert from "node:assert/strict";
import { mock, test } from "node:test";

const config = {
    runway: { key: "", url: "" },
    database: { url: "postgres://localhost/unused" },
    public: { baseUrl: "https://disposition.test" },
};
Object.assign(globalThis, { useRuntimeConfig: () => config });
const { getRunwayEvents, queueRunway } = await import("../server/utils/external/runway");

const project = { id: "7", title: "Robot arm" };
const day = (n: number) => new Date(Date.UTC(2026, 10, n));

function ship(id: number, status: "idle" | "accepted" | "rejected", seconds: number | null, reviewed: number | null) {
    return {
        id,
        user: "ana",
        status,
        statusMessage: status === "rejected" ? "not yours" : null,
        overrideSeconds: seconds,
        hackatimeSeconds: 9999,
        reviewedAt: reviewed === null ? null : day(reviewed),
        timestamp: day(1),
    };
}

function payout(id: number, shipId: number, value: number, at: number) {
    return {
        id,
        user: "ana",
        value,
        description: value > 0 ? `(automated) payout for ship #${shipId}` : `(automated) payout undone for ship #${shipId}`,
        timestamp: day(at),
    };
}

test("an approved ship sends approved and paid_out with project totals", () => {
    const events = getRunwayEvents(7, project, [ship(1, "accepted", 7200, 2)], [payout(10, 1, 50, 2), { ...payout(11, 1, 500, 2), user: "someone-else" }]);

    assert.deepEqual(events.map(event => [event.type, event.seconds, event.coins, event.key, event.at]), [
        ["approved", 7200, undefined, `project_7:approved:ship_1:${day(2).getTime()}:event_10`, undefined],
        ["paid_out", 7200, 50, "project_7:paid_out:event_10", undefined],
    ]);
});

test("a payout adjusted after re-review counts toward the paid_out total", () => {
    const adjusted = { ...payout(11, 1, -20, 3), description: "(automated) payout adjusted for ship #1" };
    const events = getRunwayEvents(7, project, [ship(1, "accepted", 3600, 3)], [payout(10, 1, 50, 2), adjusted]);

    assert.deepEqual(events.map(event => [event.type, event.seconds, event.coins, event.key]), [
        ["approved", 3600, undefined, `project_7:approved:ship_1:${day(3).getTime()}:event_11`],
        ["paid_out", 3600, 30, "project_7:paid_out:event_11"],
    ]);
});

test("undoing the approval sends recalled, and approving again uses new keys", () => {
    const first = getRunwayEvents(7, project, [ship(1, "accepted", 7200, 2)], [payout(10, 1, 50, 2)]);
    const undone = getRunwayEvents(7, project, [ship(1, "rejected", null, 3)], [payout(10, 1, 50, 2), payout(11, 1, -50, 3)], true);
    const again = getRunwayEvents(7, project, [ship(1, "accepted", 3600, 4)], [payout(10, 1, 50, 2), payout(11, 1, -50, 3), payout(12, 1, 25, 4)]);

    assert.deepEqual(undone, [{
        type: "recalled",
        project,
        reason: "Rejected after approval: not yours",
        key: "project_7:recalled:event_11",
        at: day(3).toISOString(),
    }]);
    assert.deepEqual(again.map(event => [event.type, event.seconds, event.coins]), [["approved", 3600, undefined], ["paid_out", 3600, 25]]);
    assert.equal(new Set([...first, ...again].map(event => event.key)).size, 4);
});

test("undoing one of two ships lowers the totals instead of recalling", () => {
    const events = getRunwayEvents(7, project, [ship(1, "accepted", 3600, 2), ship(2, "idle", null, null)], [payout(10, 1, 25, 2), payout(11, 2, 50, 3), payout(12, 2, -50, 4)]);

    assert.deepEqual(events.map(event => [event.type, event.seconds, event.coins, event.key]), [
        ["approved", 3600, undefined, `project_7:approved:ship_1:${day(2).getTime()}:event_12`],
        ["paid_out", 3600, 25, "project_7:paid_out:event_12"],
    ]);
});

test("an approval that paid nothing is still recalled when it is undone", () => {
    const ships = [ship(1, "idle", null, null)];
    const oldCycle = [payout(10, 1, 50, 2), payout(11, 1, -50, 3)];

    assert.deepEqual(getRunwayEvents(7, project, ships, []), []);
    assert.equal(getRunwayEvents(7, project, ships, [], false, { shipId: 1, approvedAt: day(5) })[0]?.key, `project_7:recalled:ship_1:${day(5).getTime()}`);
    assert.equal(getRunwayEvents(7, project, ships, oldCycle, false, { shipId: 1, approvedAt: day(5) })[0]?.key, `project_7:recalled:ship_1:${day(5).getTime()}`);
    assert.equal(getRunwayEvents(7, project, ships, oldCycle, false, { shipId: 1, approvedAt: day(2) })[0]?.key, "project_7:recalled:event_11");
});

test("without a key queued work never starts", async () => {
    let ran = false;
    queueRunway(async () => { ran = true; });
    await new Promise(resolve => setImmediate(resolve));

    assert.equal(ran, false);
});

test("a failing sync is logged and never throws", async () => {
    const logged = mock.method(console, "error", () => {});
    config.runway.key = "rw_test_key";

    await new Promise<void>(resolve => {
        queueRunway(async () => { throw new Error("runway is down"); });
        queueRunway(async () => resolve());
    });

    assert.equal(logged.mock.callCount(), 1);
    assert.ok(!logged.mock.calls[0]!.arguments.join(" ").includes("rw_test_key"));
    config.runway.key = "";
    logged.mock.restore();
});
