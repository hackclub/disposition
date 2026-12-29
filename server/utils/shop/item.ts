import * as z from "zod";
import { arrayContains, eq, and, getTableColumns, isNull } from "drizzle-orm";
import { projects, shopItems } from "~~/db/schema";
import { imageError } from "~~/shared/utils/attachments";
import { ITEM_MEDIA, ITEM_REGIONS } from "~~/shared/utils/shop";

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
    media: z.enum(ITEM_MEDIA), // important!!
    urls: z.string().transform((s, ctx) => {
        try { return JSON.parse(s) } catch {
            ctx.addIssue({ code: "custom", message: "urls must be a JSON array" });
            return z.NEVER;
        }
    }).pipe(z.array(z.url().or(z.literal("")))).transform(urls => urls.filter(Boolean)),
    price: z.coerce.number().int().min(1),
    maxQuantity: z.coerce.number().int().min(1).optional(),
    staffPick: z.stringbool(),
    region: z.string().transform(s => s.split(",")).pipe(z.array(z.enum(ITEM_REGIONS)).min(1)),
    image: z.instanceof(File),
    harmonic: z.stringbool()
})

export const ItemPatchBody = ItemPostBody.partial();

export function validateImage(file: File | undefined) {
    if (!(file instanceof File)) return;
    const error = imageError(file);
    if (error) throw createError({ statusCode: 400, message: error });
}

export async function userHasHarmonicProject(id: string) {
    const result = await db
        .select({ id: projects.id })
        .from(projects)
        .where(
            and(
                eq(projects.author, id), 
                arrayContains(projects.badges, ["harmonic"]),
                isNull(projects.deletedAt)
            )
        )
        .limit(1);
    
    return result.length > 0;
}