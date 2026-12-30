import { sql, lte, isNotNull, desc, gte, eq, count, notInArray, SQL, inArray, ne, and, arrayContains } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";
import { shopItems, shopOrders } from "~~/db/schema";
import { db } from "~~/server/utils/db";
import { ITEM_REGIONS } from "~~/shared/utils/shop";

const SHELF_SIZE = 15;
const GENRE_SHELVES = 8;

function latestPer(partitionBy: AnyColumn, filter?: SQL) {
    const ranked = db.select({
        ...publicItemColumns,
        rn: sql<number>`row_number() over (
                partition by ${partitionBy}
                order by ${shopItems.added} desc, ${shopItems.id} desc)`.as("rn"),
    })
        .from(shopItems)
        .where(filter)
        .as("ranked");

    return db.select().from(ranked).where(lte(ranked.rn, SHELF_SIZE));
}

function groupBy<T extends { rn: number }>(
    rows: T[],
    key: (r: T) => string,
    keys: readonly string[],
    prettyNames?: readonly string[],
) {
    const labelByKey = new Map<string, string>();
    const out: Record<string, Omit<T, "rn">[]> = {};

    keys.forEach((keyValue, index) => {
        const label = prettyNames?.[index] ?? keyValue;
        labelByKey.set(keyValue, label);
        if (!out[label]) out[label] = [];
    });

    for (const row of rows) {
        const label = labelByKey.get(key(row));
        if (!label) continue;

        const bucket = out[label] ?? [];
        out[label] = bucket;

        const { rn, ...item } = row;
        bucket.push(item);
    }

    return out;
}

export default defineEventHandler(async (event) => {
    // hello this might seem like a nightmare of a function but really im putting together the shop home screen
    // the client displays the home screen purely based on what the server gives it
    // the categories are the following:
    /*
        trending (based on order count, if there arent enough orders then its just random xdxd)
        staff picks (in the db staff pick is a timestamp so it goes by latest staff pick)
        // then a category for every media type //
        CDs
        Vinyls
        Cassettes
        Other
        // then every genre sorted by latest addition //
        // so lets say hip hop has the latest addition //
        Hip Hop (the items within the category are also sorted by latest addition)
        Rock
        Jazz
        Metal
        // etc.. //
    */

    // the client sends the region it wants to browse, defaulting to the one picked in onboarding
    const { region: requested } = getQuery(event);
    const region = ITEM_REGIONS.find(code => code === requested);
    const regionFilter = region
        ? arrayContains(shopItems.region, [region])
        : undefined;

    const staffPicks = await db.select(publicItemColumns).from(shopItems)
        .where(and(isNotNull(shopItems.staffPickAt), regionFilter))
        .orderBy(desc(shopItems.staffPickAt))
        .limit(SHELF_SIZE);

    const trending = await db.select(publicItemColumns).from(shopOrders)
        .innerJoin(shopItems, eq(shopOrders.item, shopItems.id))
        .where(and(gte(shopOrders.timestamp, sql`now() - interval '7 days'`), ne(shopOrders.status, 'cancelled'), regionFilter))
        .groupBy(shopItems.id)
        .orderBy(desc(count()), desc(shopItems.id))
        .limit(SHELF_SIZE);

    // if there arent enough trending items just add random items
    if (trending.length < SHELF_SIZE) {
        const filler = await db.select(publicItemColumns).from(shopItems)
            .where(and(trending.length ? notInArray(shopItems.id, trending.map(t => t.id)) : undefined, regionFilter))
            .orderBy(sql`random()`)
            .limit(SHELF_SIZE - trending.length)
        trending.push(...filler);
    }

    const mediaRows = await latestPer(shopItems.media, regionFilter);

    const topGenres = await db.select({ genre: shopItems.genre! }).from(shopItems)
        .where(and(isNotNull(shopItems.genre), regionFilter))
        .groupBy(shopItems.genre)
        .orderBy(desc(count()), shopItems.genre)
        .limit(GENRE_SHELVES)
        .then(rows => rows.map(r => r.genre).filter((genre): genre is string => genre !== null))

    const genreRows = topGenres.length
        ? await latestPer(shopItems.genre, and(inArray(shopItems!.genre!, topGenres), regionFilter))
        : [];

    return {
        "Featured": { "Trending": trending, "Staff Picks": staffPicks },
        "By Media": groupBy(mediaRows, r => r.media, ["cd", "vinyl", "cassette", "other"], ["CDs", "Vinyl", "Cassette", "Other"]),
        "By Genre": groupBy(genreRows, r => r!.genre!, topGenres),
    }
});
