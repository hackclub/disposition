import { App } from "@slack/bolt";
import type { webApi } from "@slack/bolt";
import type { KnownBlock } from "@slack/types";
import type { Notification } from "~~/server/utils/notification";

const dispoChannel = "C0C2W0U4EQ6";
const invitesPerCall = 100;

const config = useRuntimeConfig();
export const slackBot = new App({
    token: config.slack.token,
    appToken: config.slack.appToken,
    socketMode: true,
});

export async function sendSlackDM(slackId: string, text: string, blocks?: KnownBlock[]) {
    return slackBot.client.chat.postMessage({
        channel: slackId,
        text, // fallback
        blocks,
    });
}

export async function sendSlackNotification(slackId: string, notification: Notification) {
    return sendSlackDM(
        slackId,
        `${notification.title}: ${notification.description}`,
        [
            {
                type: "context",
                elements: [
                    { type: "mrkdwn", text: `Yo... Benji here, ${notification.type === "announcement" ? "there's a new announcement" : "you got a notification"} on Disposition!` },
                ],
            },
            {
                type: "section",
                text: { type: "mrkdwn", text: `*${notification.title}*` },
            },
            {
                type: "section",
                text: { type: "mrkdwn", text: notification.description },
            },
        ],
    );
}

export async function joinSlackChannel(slackIds: string[]) {
    const outcomes: Record<string, number> = {};
    const count = (outcome = "unknown error", amount = 1) => {
        if (amount > 0) outcomes[outcome] = (outcomes[outcome] ?? 0) + amount;
    };

    for (let i = 0; i < slackIds.length; i += invitesPerCall) {
        let pending = slackIds.slice(i, i + invitesPerCall);

        while (pending.length) {
            const result = await slackBot.client.conversations.invite({ channel: dispoChannel, users: pending.join(","), force: true })
                .catch((err: any): webApi.ConversationsInviteResponse => err?.data ?? { ok: false, error: err?.message });
            const rejected = result.errors ?? [];
            const named = rejected.filter(entry => entry.user && pending.includes(entry.user));

            if (result.ok) {
                for (const entry of rejected) count(entry.error);
                count("invited", pending.length - rejected.length);
                break;
            }
            if (!named.length) {
                count(result.error, pending.length);
                break;
            }

            for (const entry of named) count(entry.error);
            pending = pending.filter(id => !named.some(entry => entry.user === id));
        }
    }

    return outcomes;
}

export async function sendShopUpdate(action: "added" | "updated" | "deleted", item: { id: number; album: string; artist?: string | null; price: number; image: string }) {
    const channel = config.slack.shopChannel;
    if (!channel) return;

    const heading = { added: "New in the shop", updated: "Updated in the shop", deleted: "Removed from the shop" }[action];
    const name = item.artist ? `${item.album} by ${item.artist}` : item.album;
    const text = `${heading}: ${name}, ${item.price}`;
    const image = action !== "deleted" && { type: "image" as const, image_url: `${config.public.baseUrl}/images/${item.image}`, alt_text: name };

    await slackBot.client.chat.postMessage({
        channel,
        text,
        blocks: [{
            type: "section",
            text: { type: "mrkdwn", text: `${heading}\n*${name}*\nPrice: ${item.price}` },
            ...(image && { accessory: image }),
        }],
    }).catch(err => console.error(`[shop ${item.id}] slack update failed`, err?.data?.error ?? err));
}
