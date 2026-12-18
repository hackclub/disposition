import assert from "node:assert/strict";
import { test } from "node:test";
import { fromCoins, toCoins } from "../shared/utils/currency";

test("dollars and hours convert to whole coins", () => {
    assert.equal(toCoins(12, "usd"), 60);
    assert.equal(toCoins(2, "hours"), 50);
    assert.equal(toCoins(40, "coins"), 40);
    // $3.99 is 19.95 coins, which rounds to 20
    assert.equal(toCoins(3.99, "usd"), 20);
});

test("a coin price shows the same in every unit after a round trip", () => {
    for (const coins of [1, 7, 60, 123]) {
        for (const unit of ["coins", "usd", "hours"] as const) {
            assert.equal(toCoins(fromCoins(coins, unit), unit), coins);
        }
    }
});
