// the shop's exchange rates, same as the ones in content/getting-started/shop.md
// prices are always stored in coins, the other units are only for typing them in

export const COINS_PER_USD = 5;
export const COINS_PER_HOUR = 25;

export type PriceUnit = "coins" | "usd" | "hours";

const COINS_PER_UNIT: Record<PriceUnit, number> = {
    coins: 1,
    usd: COINS_PER_USD,
    hours: COINS_PER_HOUR,
};

// prices are whole coins, so anything typed in another unit gets rounded to the nearest coin
export function toCoins(amount: number, unit: PriceUnit): number {
    return Math.round(amount * COINS_PER_UNIT[unit]);
}

// rounded to cents, which is plenty for showing a price in dollars or hours
export function fromCoins(coins: number, unit: PriceUnit): number {
    return Math.round(coins / COINS_PER_UNIT[unit] * 100) / 100;
}
