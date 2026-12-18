import assert from "node:assert/strict";
import { test } from "node:test";
import { OrderAdminPatchBody, OrderPatchBody } from "../server/utils/shop/order";
import { isHcbLink, needsTracking } from "../shared/utils/tracking";

test("an admin clears tracking and notes by sending them empty", () => {
    assert.deepEqual(OrderAdminPatchBody.parse({ status: "claimed", tracking: "", internalMessage: "   " }), {
        status: "claimed",
        tracking: null,
        internalMessage: null,
    });
});

test("tracking and notes are trimmed, and anything that wasn't sent is left alone", () => {
    assert.deepEqual(OrderAdminPatchBody.parse({ tracking: " https://www.ups.com/track?tracknum=1Z999AA10123456784\n", internalMessage: " ordered from discogs " }), {
        tracking: "https://www.ups.com/track?tracknum=1Z999AA10123456784",
        internalMessage: "ordered from discogs",
    });
    assert.deepEqual(OrderAdminPatchBody.parse({ status: "fulfilled" }), { status: "fulfilled" });
    assert.deepEqual(OrderAdminPatchBody.parse({}), {});
});

test("a status that isn't an order status is refused", () => {
    assert.equal(OrderAdminPatchBody.safeParse({ status: "accepted" }).success, false);
});

test("a user can only cancel, and can't write tracking or internal notes", () => {
    assert.deepEqual(OrderPatchBody.parse({ status: "cancelled", tracking: "fake", internalMessage: "fake" }), { status: "cancelled" });
    assert.equal(OrderPatchBody.safeParse({ status: "fulfilled" }).success, false);
});

test("tracking has to be a link", () => {
    assert.equal(OrderAdminPatchBody.safeParse({ tracking: "1Z999AA10123456784" }).success, false);
    assert.equal(OrderAdminPatchBody.safeParse({ tracking: "javascript:alert(1)" }).success, false);
    assert.equal(OrderAdminPatchBody.safeParse({ tracking: "https://hcb.hackclub.com/grants/abc123" }).success, true);
});

test("an order can't be fulfilled without a tracking link", () => {
    assert.equal(needsTracking("fulfilled", null), true);
    assert.equal(needsTracking("fulfilled", "https://hcb.hackclub.com/grants/abc123"), false);
    assert.equal(needsTracking("claimed", null), false);
    assert.equal(needsTracking("cancelled", null), false);
});

test("hcb grant links are told apart from carrier tracking", () => {
    assert.equal(isHcbLink("https://hcb.hackclub.com/grants/abc123"), true);
    assert.equal(isHcbLink("https://tools.usps.com/go/TrackConfirmAction?tLabels=9400"), false);
    assert.equal(isHcbLink("https://hcb.hackclub.com.evil.example/grants/abc123"), false);
});
