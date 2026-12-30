type SearchableItem = {
    album: string;
    artist?: string | null;
    genre?: string | null;
    description?: string;
    media: string;
    region?: string[];
    harmonic?: boolean;
};

const MEDIA_TERMS: Record<string, string[]> = {
    vinyl: ["vinyl", "vinyls", "record", "records", "lp"],
    cd: ["cd", "cds"],
    cassette: ["cassette", "cassettes", "tape", "tapes"],
    other: ["other"],
};

// fucking black magic
// i dont know how it works and you dont need to know either
function normalize(value: string) {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/['’]/g, "")
        .replace(/[^\p{L}\p{N}]+/gu, " ")
        .trim()
}

function tokenScore(token: string, text: string, prefixWeight: number, containsWeight: number) {
    if (!text) return 0;
    const words = text.split(" ");
    if (words.some(word => word.startsWith(token))) return prefixWeight;
    if (text.includes(token)) return containsWeight;
    if (words.some((_, i) => words.slice(i, i + token.length).join("").startsWith(token))) return containsWeight;
    return 0;
}

export function searchShopItems<T extends SearchableItem>(items: T[], rawQuery: string, region?: string): T[] {
    const inRegion = region ? items.filter(item => item.region?.includes(region)) : items;
    if (!rawQuery.trim()) return inRegion;

    const tokens = normalize(rawQuery).split(" ").filter(Boolean);
    if (!tokens.length) return [];

    const scored: { item: T; score: number }[] = [];

    for (const item of inRegion) {
        const album = normalize(item.album);
        const artist = normalize(item.artist ?? "");
        const genre = normalize(item.genre ?? "");
        const description = normalize(item.description ?? "");
        const mediaWords = MEDIA_TERMS[item.media] ?? [item.media];

        let total = 0;
        let matchedAll = true;

        for (const token of tokens) {
            const best = Math.max(
                tokenScore(token, album, 10, 6),
                tokenScore(token, artist, 8, 5),
                tokenScore(token, genre, 4, 2),
                mediaWords.some(w => w.startsWith(token)) ? 3 : 0,
                item.harmonic && "harmonic".startsWith(token) ? 3 : 0,
                tokenScore(token, description, 1, 1),
            );

            if (best === 0) {
                matchedAll = false;
                break;
            }
            total += best;
        }

        if (matchedAll) scored.push({ item, score: total });
    }

    return scored.sort((a, b) => b.score - a.score).map(entry => entry.item);
}