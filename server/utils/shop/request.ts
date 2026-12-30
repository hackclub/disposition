import * as z from "zod";
import { shopRequestStatus } from "~~/db/schema";
import { ITEM_MEDIA } from "~~/shared/utils/shop";

const RequestPostBody = z.object({
    album: z.string().min(1).max(255),
    artist: z.string().max(255).optional(),
    media: z.enum(ITEM_MEDIA),
    message: z.string()
})

const RequestAdminPatchBody = z.object({
    status: z.enum(shopRequestStatus.enumValues)
});

export { RequestPostBody, RequestAdminPatchBody }
