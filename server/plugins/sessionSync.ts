import { eq } from "drizzle-orm";
import { users } from "~~/db/schema";

export default defineNitroPlugin(() => {
    sessionHooks.hook("fetch", async (session, event) => {
        if (!session.user) return;
        const [result] = await db.select({ ...privateUserColumns, permissions: users.permissions }).from(users).where(eq(users.hcaId, session.user.id));
        if (!result) {
            await clearUserSession(event);
            throw createError({ statusCode: 401, message: "Invalid session! Please log in again." });
        }

        session.user = {
            id: session.user.id,
            firstName: result.firstName,
            lastName: result.lastName,
            username: result.username,
            email: result.email,
            slackId: result.slackId,
            yswsEligible: result.yswsEligible,
            verificationStatus: result.verificationStatus,
            permissions: result.permissions,
            hasHarmonicProject: await userHasHarmonicProject(session.user.id)
        }
    });
});
