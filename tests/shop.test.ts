import assert from "node:assert/strict";
import { test } from "node:test";
import { OrderAdminPatchBody, OrderPatchBody } from "../server/utils/shop/order";

test("an admin clears tracking and notes by sending them empty", () => {
    assert.deepEqual(OrderAdminPatchBody.parse({ status: "claimed", tracking: "", internalMessage: "   " }), {
        status: "claimed",
        tracking: null,
        internalMessage: null,
    });
});

test("tracking and notes are trimmed, and anything that wasn't sent is left alone", () => {
    assert.deepEqual(OrderAdminPatchBody.parse({ tracking: " 1Z999AA10123456784\n", internalMessage: " ordered from discogs " }), {
        tracking: "1Z999AA10123456784",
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
