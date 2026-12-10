import { App } from "@slack/bolt";
import type { webApi } from "@slack/bolt";
import type { KnownBlock } from "@slack/types";
import type { Notification } from "~~/server/utils/notification";

const dispoChannel = "C0C2W0U4EQ6";
const maxInvitesPerCall = 1000;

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
    const count = (outcome: string, amount = 1) => {
        if (amount) outcomes[outcome] = (outcomes[outcome] ?? 0) + amount;
    };

    for (let i = 0; i < slackIds.length; i += maxInvitesPerCall) {
        let pending = slackIds.slice(i, i + maxInvitesPerCall);

        while (pending.length) {
            const result = await slackBot.client.conversations.invite({ channel: dispoChannel, users: pending.join(","), force: true })
                .catch((err: any): webApi.ConversationsInviteResponse => err?.data ?? { ok: false, error: err?.message });
            const skipped = (result.errors ?? []).filter(entry => entry.user && pending.includes(entry.user));

            for (const entry of skipped) count(entry.error ?? "unknown error");
            pending = pending.filter(id => !skipped.some(entry => entry.user === id));

            if (result.ok) count("added", pending.length);
            else if (!skipped.length) count(result.error ?? "unknown error", pending.length);
            if (result.ok || !skipped.length) break;
        }
    }

    return outcomes;
}
