import { eq } from "drizzle-orm";
import { users } from "~~/db/schema";
import { requirePermissions } from "~~/server/utils/user/permissions";
import { joinSlackChannel } from "~~/server/utils/external/slack";

export default defineEventHandler(async event => {
    await requirePermissions(event, ["announcements"]);

    const members = await db.select({ slackId: users.slackId }).from(users).where(eq(users.system, false));
    const result = { users: members.length, ...await joinSlackChannel(members.map(member => member.slackId)) };

    console.log("[slack] channel backfill:", JSON.stringify(result));
    return result;
})
