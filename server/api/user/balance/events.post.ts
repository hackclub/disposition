// okay i actually don't know why this is even an api request
// bad bad bad bad horrible bad terrible bad bad

// import { BalanceEventPostBody } from "~~/server/utils/user/balanceEvent";
// import * as z from "zod";
// import { balanceEvents } from "~~/db/schema";
// import { queueRunway, syncRunwayCurrency } from "~~/server/utils/external/runway";

// export default defineEventHandler(async event => {
//     const session = await requirePermissions(event, ["orders"]);

//     const form = await readFormData(event);
//     const parsed = BalanceEventPostBody.safeParse(Object.fromEntries(form));
//     if (!parsed.success) {
//         throw createError({
//             statusCode: 400,
//             message: "Invalid input",
//             data: z.flattenError(parsed.error),
//         })
//     }

//     const balanceEvent: typeof balanceEvents.$inferInsert = {
//         user: parsed.data.user,
//         description: parsed.data.description,
//         value: parsed.data.value,
//         author: session.user.id,
//     }

//     const [result] = await db.insert(balanceEvents).values(balanceEvent).returning({ id: balanceEvents.id });
//     queueRunway(syncRunwayCurrency);
//     setResponseStatus(event, 201);
//     return { id: result!.id };
// })