import { getTableColumns } from "drizzle-orm";
import * as z from "zod";
import { shopOrders } from "~~/db/schema";
import { isTrackingLink, TRACKING_LINK_MESSAGE } from "~~/shared/utils/tracking";

const { internalMessage, ...publicOrderColumns } = getTableColumns(shopOrders);

const OrderPostBody = z.object({
    item: z.coerce.number().int().positive(),
    quantity: z.coerce.number().int().positive().default(1),
    message: z.string().max(2048).optional(),
    address: z.string().min(1).max(12),
})

// missing = leave alone, "" clears it
const clearableText = z.string().trim().transform(value => value || null).optional();
const clearableTrackingLink = z.string().trim()
    .refine(value => !value || isTrackingLink(value), TRACKING_LINK_MESSAGE)
    .transform(value => value || null)
    .optional();

const OrderAdminPatchBody = z.object({
    status: z.enum(["idle", "claimed", "cancelled", "fulfilled"]).optional(),
    internalMessage: clearableText,
    tracking: clearableTrackingLink,
})

const OrderPatchBody = z.object({
    status: z.enum(["cancelled"]).optional(),
    message: z.string().max(2048).optional(),
})

export { OrderPostBody, OrderAdminPatchBody, OrderPatchBody, publicOrderColumns }
