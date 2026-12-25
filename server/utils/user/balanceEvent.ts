import * as z from "zod";

export const BalanceEventPostBody = z.object({
    user: z.string().min(1),
    value: z.number(),
    description: z.string().min(1)
})