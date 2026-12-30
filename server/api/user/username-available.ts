import { and, eq, ne } from "drizzle-orm";
import * as z from "zod";
import { users } from "~~/db/schema";

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);
    const { username } = await getValidatedQuery(event, z.object({
        username: z.string().min(1).max(32),
    }).parse);

    const [current] = await db.select({ username: users.username }).from(users).where(eq(users.hcaId, session.user.id));
    if (username === current?.username) return { available: true };

    const slug = slugifyUsername(username);
    if (slug !== username) return { available: false, reason: "invalid" };

    const [taken] = await db.select({ hcaId: users.hcaId })
        .from(users)
        .where(and(eq(users.username, username), ne(users.hcaId, session.user.id)))
        .limit(1);

    return { available: !taken };
});