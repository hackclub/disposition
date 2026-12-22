// the client gets its permissions through the session. they come from the db on every fetch and not from the cookie,
// so changing someone's permissions only takes a refresh and not a new login
export default defineNitroPlugin(() => {
    sessionHooks.hook("fetch", async (session, event) => {
        if (!session.user) return;
        const { permissions } = await getPermissions(event);
        session.user = { ...session.user, permissions };
    });
});
