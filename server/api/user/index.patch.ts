import { and, eq, ne } from "drizzle-orm";
import * as z from "zod";
import { users } from "~~/db/schema";
import { slugifyUsername } from "~~/server/utils/user/user";

// drizzle can wrap pg errors, so unwrap `cause` before inspecting
function isUniqueViolation(error: unknown, constraint: string) {
    const err = (error as { cause?: unknown }).cause ?? error;
    const { code, constraint: name } = err as { code?: string; constraint?: string };
    return code === "23505" && name === constraint;
}

export default defineEventHandler(async event => {
    const session = await requireUserSession(event);

    const form = await readFormData(event);
    const parsed = UserPatchBody.safeParse(Object.fromEntries(form));
    if (!parsed.success) throw createError({
        statusCode: 400,
        message: "Invalid input",
        data: z.flattenError(parsed.error),
    })

    // normalize the username the same way it is normalized when generated; leave unchanged usernames alone
    const rawUsername = parsed.data.username === session.user.username ? undefined : parsed.data.username;
    const username = rawUsername === undefined ? undefined : slugifyUsername(rawUsername);
    if (username !== undefined && username !== rawUsername) throw createError({
        statusCode: 400,
        message: "Invalid username",
        data: { username: "Usernames must be 2-24 characters, letters, numbers and underscores only" },
    })

    // check ahead of the unique constraint so we can return a nice error
    if (username !== undefined) {
        const [taken] = await db.select({ hcaId: users.hcaId })
            .from(users)
            .where(and(eq(users.username, username), ne(users.hcaId, session.user.id)))
            .limit(1);

        if (taken) throw createError({
            statusCode: 409,
            message: "Username already taken",
            data: { username: "That username is already taken" },
        })
    }

    const clearBanner = parsed.data.banner === "";
    let uploaded;
    if (parsed.data.banner instanceof File && parsed.data.banner.size > 0) {
        validateImage(parsed.data.banner);

        uploaded = await blob.put(parsed.data.banner.name, parsed.data.banner, {
            addRandomSuffix: true,
            prefix: "banner",
        });
    }

    // remember the old banner so its blob can be deleted once it's been replaced or cleared
    const [existing] = (uploaded || clearBanner)
        ? await db.select({ banner: users.banner }).from(users).where(eq(users.hcaId, session.user.id))
        : [];

    let result;
    try {
        [result] = await db.update(users)
            .set({
                username,
                bio: parsed.data.bio,
                onboardedAt: parsed.data.onboardedAt,
                banner: clearBanner ? null : uploaded?.pathname,
            })
            .where(eq(users.hcaId, session.user.id))
            .returning({ id: users.hcaId })
    } catch (error) {
        // the update didn't happen, so don't leave the new upload lying around
        if (uploaded) await blob.del(uploaded.pathname).catch(console.error);

        // someone could have grabbed the username between the check and the update
        if (isUniqueViolation(error, "users_username_unique")) throw createError({
            statusCode: 409,
            message: "Username already taken",
            data: { username: "That username is already taken" },
        })

        throw error;
    }

    if(!result) throw createError({
        statusCode: 500,
        message: "Error updating database user"
    })

    if (existing?.banner) await blob.del(existing.banner).catch(console.error);

    const {id: _id, ...sessionData} = session;
    await replaceUserSession(event, {
        ...sessionData,
        user: {
            ...session.user,
            username: parsed.data.username ? parsed.data.username : session.user.username,
        }
    });

    return { id: result.id }
});
