import { queueRunway, syncRunway, syncRunwayCurrency } from "~~/server/utils/external/runway";

export default defineNitroPlugin(nitroApp => {
    const timer = setInterval(() => queueRunway(() => new Date().getUTCHours() === 9 ? syncRunway() : syncRunwayCurrency()), 60 * 60 * 1000);
    timer.unref();
    nitroApp.hooks.hook("close", () => clearInterval(timer));
});
