import assert from "node:assert/strict";
import { test } from "node:test";

const answers: Record<string, unknown>[] = [];
const invites: Record<string, string>[] = [];

Object.assign(globalThis, {
    useRuntimeConfig: () => ({ slack: { token: "xoxb-test", appToken: "xapp-test" } }),
    fetch: async (url: string, request: { body: string }) => {
        if (!url.endsWith("/conversations.invite")) return Response.json({ ok: true });
        const { channel, users, force } = Object.fromEntries(new URLSearchParams(request.body));
        invites.push({ channel: channel!, users: users!, force: force! });
        return Response.json(answers.shift());
    },
});
const { joinSlackChannel } = await import("../server/utils/external/slack");

async function join(slackIds: string[], ...slackAnswers: Record<string, unknown>[]) {
    invites.length = 0;
    answers.push(...slackAnswers);
    const outcomes = await joinSlackChannel(slackIds);
    assert.equal(answers.length, 0);
    return { outcomes, invited: invites.map(invite => invite.users) };
}

test("someone logging in is added, and left alone when they are already in", async () => {
    assert.deepEqual(await join(["U1"], { ok: true }), { outcomes: { added: 1 }, invited: ["U1"] });
    assert.deepEqual(invites, [{ channel: "C0C2W0U4EQ6", users: "U1", force: "true" }]);

    const again = await join(["U1"], { ok: false, error: "already_in_channel", errors: [{ ok: false, error: "already_in_channel" }] });
    assert.deepEqual(again, { outcomes: { already_in_channel: 1 }, invited: ["U1"] });
});

test("a backfill adds whoever it can and counts the rest by reason", async () => {
    const { outcomes, invited } = await join(["U1", "U2", "U3", "U4"], {
        ok: true,
        errors: [{ user: "U2", ok: false, error: "already_in_channel" }, { user: "U4", ok: false, error: "user_not_found" }],
    });

    assert.deepEqual(outcomes, { added: 2, already_in_channel: 1, user_not_found: 1 });
    assert.deepEqual(invited, ["U1,U2,U3,U4"]);
});

test("when slack rejects the whole call over some users, the others are invited again", async () => {
    const { outcomes, invited } = await join(
        ["U1", "U2", "U3"],
        { ok: false, error: "already_in_channel", errors: [{ user: "U2", ok: false, error: "already_in_channel" }] },
        { ok: true },
    );

    assert.deepEqual(outcomes, { added: 2, already_in_channel: 1 });
    assert.deepEqual(invited, ["U1,U2,U3", "U1,U3"]);
});

test("a failure that is not about a user counts everyone once and is not retried", async () => {
    const { outcomes, invited } = await join(["U1", "U2"], { ok: false, error: "not_in_channel" });

    assert.deepEqual(outcomes, { not_in_channel: 2 });
    assert.deepEqual(invited, ["U1,U2"]);
});

test("more users than one call takes are split across calls", async () => {
    const slackIds = Array.from({ length: 1001 }, (_, i) => `U${i}`);
    const { outcomes, invited } = await join(slackIds, { ok: true }, { ok: true });

    assert.deepEqual(outcomes, { added: 1001 });
    assert.deepEqual(invited.map(users => users.split(",").length), [1000, 1]);
});
