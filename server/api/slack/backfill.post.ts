import { eq } from "drizzle-orm";
import { users } from "~~/db/schema";
import { requireAdmin } from "~~/server/utils/requireAdmin";
import { joinSlackChannel } from "~~/server/utils/external/slack";

export default defineEventHandler(async event => {
    await requireAdmin(event);

    const members = await db.select({ slackId: users.slackId }).from(users).where(eq(users.system, false));
    const result = { users: members.length, ...await joinSlackChannel(members.map(member => member.slackId)) };

    console.log("[slack] channel backfill:", JSON.stringify(result));
    return result;
})
