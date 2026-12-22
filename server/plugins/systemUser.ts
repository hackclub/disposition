import { users } from "~~/db/schema";

export default defineNitroPlugin(async () => {
    if (import.meta.prerender) return;

    const user: typeof users.$inferInsert = {
        hcaId: "system",
        email: "system@disposition.invalid",
        slackId: "SYSTEM",
        firstName: "System",
        lastName: "User",
        username: "system",
        yswsEligible: false,
        verificationStatus: "verified",
        system: true,
        permissions: [],
    };

    await db.insert(users).values(user).onConflictDoNothing({ target: users.hcaId });
});
