import assert from "node:assert/strict";
import { test } from "node:test";
import { searchShopItems } from "../app/utils/search";

const items = [
    { album: "Automatic for the People", artist: "R.E.M.", media: "cd" },
    { album: "Straight Outta Compton", artist: "N.W.A", media: "vinyl" },
    { album: "The Blueprint", artist: "JAY-Z", media: "cd" },
    { album: "Back in Black", artist: "AC/DC", media: "vinyl" },
    { album: "無罪モラトリアム", artist: "椎名林檎", media: "cd" },
    { album: "Группа крови", artist: "Кино", media: "cassette" },
];
const find = (query: string) => searchShopItems(items, query).map(item => item.artist);

test("punctuated names are found without the punctuation", () => {
    assert.deepEqual(find("rem"), ["R.E.M."]);
    assert.deepEqual(find("nwa"), ["N.W.A"]);
    assert.deepEqual(find("jayz"), ["JAY-Z"]);
    assert.deepEqual(find("acdc"), ["AC/DC"]);
    assert.deepEqual(find("AC/DC"), ["AC/DC"]);
});

test("non-latin searches only return what matches", () => {
    assert.deepEqual(find("椎名"), ["椎名林檎"]);
    assert.deepEqual(find("モラトリアム"), ["椎名林檎"]);
    assert.deepEqual(find("кино"), ["Кино"]);
    assert.deepEqual(find("сплин"), []);
});
