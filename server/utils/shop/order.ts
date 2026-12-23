import { getTableColumns } from "drizzle-orm";
import * as z from "zod";
import { shopOrders, shopOrderStatus } from "~~/db/schema";
import { isTrackingLink } from "~~/shared/utils/tracking";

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
    .refine(value => !value || isTrackingLink(value), "Tracking has to be a link (https://...): the carrier's tracking page, or the HCB grant")
    .transform(value => value || null)
    .optional();

const OrderAdminPatchBody = z.object({
    status: z.enum(shopOrderStatus.enumValues).optional(),
    internalMessage: clearableText,
    tracking: clearableTrackingLink,
})

const OrderPatchBody = z.object({
    status: z.enum(["cancelled"]).optional(),
    message: z.string().max(2048).optional(),
})

export { OrderPostBody, OrderAdminPatchBody, OrderPatchBody, publicOrderColumns }
