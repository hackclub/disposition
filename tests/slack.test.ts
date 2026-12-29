import assert from "node:assert/strict";
import { test } from "node:test";

const answers: Record<string, unknown>[] = [];
const invites: Record<string, string>[] = [];
const posts: Record<string, string>[] = [];

Object.assign(globalThis, {
    useRuntimeConfig: () => ({ slack: { token: "xoxb-test", appToken: "xapp-test", shopChannel: "CSHOP" }, public: { baseUrl: "https://dispo.test" } }),
    fetch: async (url: string, request: { body: string }) => {
        if (url.endsWith("/chat.postMessage")) {
            posts.push(Object.fromEntries(new URLSearchParams(request.body)));
            return Response.json({ ok: true });
        }
        if (!url.endsWith("/conversations.invite")) return Response.json({ ok: true });
        const { channel, users, force } = Object.fromEntries(new URLSearchParams(request.body));
        invites.push({ channel: channel!, users: users!, force: force! });
        return Response.json(answers.shift());
    },
});
const { joinSlackChannel, sendShopUpdate } = await import("../server/utils/external/slack");

async function join(slackIds: string[], ...slackAnswers: Record<string, unknown>[]) {
    invites.length = 0;
    answers.push(...slackAnswers);
    const outcomes = await joinSlackChannel(slackIds);
    assert.equal(answers.length, 0);
    return { outcomes, invited: invites.map(invite => invite.users) };
}

test("someone logging in is added, and left alone when they are already in", async () => {
    assert.deepEqual(await join(["U1"], { ok: true }), { outcomes: { invited: 1 }, invited: ["U1"] });
    assert.deepEqual(invites, [{ channel: "C0C2W0U4EQ6", users: "U1", force: "true" }]);

    const again = await join(["U1"], { ok: false, error: "already_in_channel", errors: [{ ok: false, error: "already_in_channel" }] });
    assert.deepEqual(again, { outcomes: { already_in_channel: 1 }, invited: ["U1"] });
});

test("a backfill invites whoever it can and counts the rest by reason", async () => {
    const { outcomes, invited } = await join(["U1", "U2", "U3", "U4", "U5"], {
        ok: true,
        errors: [{ user: "U2", ok: false, error: "already_in_channel" }, { user: "U4", ok: false, error: "user_not_found" }, { ok: false }],
    });

    assert.deepEqual(outcomes, { invited: 2, already_in_channel: 1, user_not_found: 1, "unknown error": 1 });
    assert.deepEqual(invited, ["U1,U2,U3,U4,U5"]);
});

test("when slack rejects the whole call over some users, the others are invited again", async () => {
    const { outcomes, invited } = await join(
        ["U1", "U2", "U3"],
        { ok: false, error: "already_in_channel", errors: [{ user: "U2", ok: false, error: "already_in_channel" }] },
        { ok: true },
    );

    assert.deepEqual(outcomes, { invited: 2, already_in_channel: 1 });
    assert.deepEqual(invited, ["U1,U2,U3", "U1,U3"]);
});

test("a failure that is not about a user counts everyone once and is not retried", async () => {
    const { outcomes, invited } = await join(["U1", "U2"], { ok: false, error: "not_in_channel" });

    assert.deepEqual(outcomes, { not_in_channel: 2 });
    assert.deepEqual(invited, ["U1,U2"]);
});

test("more users than one call takes are split across calls", async () => {
    const slackIds = Array.from({ length: 101 }, (_, i) => `U${i}`);
    const { outcomes, invited } = await join(slackIds, { ok: true }, { ok: true });

    assert.deepEqual(outcomes, { invited: 101 });
    assert.deepEqual(invited.map(users => users.split(",").length), [100, 1]);
});

test("shop changes post the album, price and cover to the shop channel", async () => {
    posts.length = 0;
    await sendShopUpdate("added", { id: 7, album: "Blonde", artist: "Frank Ocean", price: 40, image: "images/blonde.png" });
    await sendShopUpdate("deleted", { id: 7, album: "Blonde", artist: null, price: 40, image: "images/blonde.png" });

    const [added, deleted] = posts.map(post => ({ channel: post.channel, text: post.text, section: JSON.parse(post.blocks!)[0] }));
    assert.deepEqual(added, {
        channel: "CSHOP",
        text: "New in the shop: Blonde by Frank Ocean, 40",
        section: {
            type: "section",
            text: { type: "mrkdwn", text: "New in the shop\n*Blonde by Frank Ocean*\nPrice: 40" },
            accessory: { type: "image", image_url: "https://dispo.test/images/images/blonde.png", alt_text: "Blonde by Frank Ocean" },
        },
    });
    assert.equal(deleted!.text, "Removed from the shop: Blonde, 40");
    assert.equal(deleted!.section.accessory, undefined);
});

test("an edit lists only what changed, and an edit that changed nothing posts nothing", async () => {
    posts.length = 0;
    const before = { id: 7, album: "Blonde", artist: "Frank Ocean", genre: null, price: 40, image: "images/old.png", maxQuantity: 1, media: "vinyl", region: ["na", "eu"], description: "orange", urls: ["https://a.test"] };

    await sendShopUpdate("updated", { ...before, artist: "Frank Ocean", genre: "", price: 100, image: "images/new.png", description: "orange!" }, before);
    await sendShopUpdate("updated", { ...before, genre: "" }, before);

    assert.equal(posts.length, 1);
    assert.equal(posts[0]!.text, "Updated in the shop: Blonde by Frank Ocean (Price: 40 → 100, Description edited, New cover)");
    assert.equal(JSON.parse(posts[0]!.blocks!)[0].text.text, "Updated in the shop\n*Blonde by Frank Ocean*\n• Price: 40 → 100\n• Description edited\n• New cover");
});

test("harmonic items are noted when added and tracked when edited", async () => {
    posts.length = 0;
    const base = { id: 8, album: "Discovery", artist: "Daft Punk", price: 50, image: "images/discovery.png", harmonic: true };

    await sendShopUpdate("added", base);
    await sendShopUpdate("updated", { ...base, harmonic: false }, base);
    await sendShopUpdate("updated", { ...base, harmonic: true }, base);

    assert.equal(posts.length, 2);
    assert.equal(posts[0]!.text, "New in the shop: Discovery by Daft Punk, 50 (harmonic)");
    assert.equal(JSON.parse(posts[0]!.blocks!)[0].text.text, "New in the shop\n*Discovery by Daft Punk*\nPrice: 50\nHarmonic item");
    assert.equal(posts[1]!.text, "Updated in the shop: Discovery by Daft Punk (Harmonic: yes → no)");
    assert.equal(JSON.parse(posts[1]!.blocks!)[0].text.text, "Updated in the shop\n*Discovery by Daft Punk*\n• Harmonic: yes → no");
});
