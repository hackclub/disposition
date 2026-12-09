import * as z from "zod";
import { getTableColumns } from "drizzle-orm";
import { shopItems } from "~~/db/schema";

function getPublicItemColumns() {
    const { urls, staffPickAt, ...publicItemColumns } = getTableColumns(shopItems);
    return publicItemColumns
}

export const publicItemColumns = getPublicItemColumns();

export const ItemPostBody = z.object({
    album: z.string().min(1).max(255),
    artist: z.string().nullish(),
    genre: z.string().nullish(),
    description: z.string().max(2048),
    media: z.enum(["cd", "vinyl", "cassette", "other"]), // important!!
    urls: z.string().transform((s, ctx) => {
        try { return JSON.parse(s) } catch {
            ctx.addIssue({ code: "custom", message: "urls must be a JSON array" });
            return z.NEVER;
        }
    }).pipe(z.array(z.url().or(z.literal("")))).transform(urls => urls.filter(Boolean)),
    price: z.coerce.number().int().min(1),
    maxQuantity: z.coerce.number().int().min(1).optional(),
    staffPick: z.stringbool(),
    region: z.string().transform(s => s.split(",")).pipe(z.array(z.enum(["na", "sa", "eu", "af", "as", "oc"])).min(1)),
    image: z.instanceof(File),
})

export const ItemPatchBody = ItemPostBody.partial();

export function validateImage(file: File | undefined) {
    if (!(file instanceof File)) return;
    if (file.size > 16 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        throw createError({ statusCode: 400, message: "Invalid image" });
    }
}