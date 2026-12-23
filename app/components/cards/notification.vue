<script setup lang="ts">
import type { Notification } from '~~/shared/types/notification';
import type { NotificationInstance } from '~/types/notification';
import { Markdown } from '~/utils';
import { limitMarkdown } from '~/utils/index';

const props = withDefaults(defineProps<{ notification: NotificationInstance | Notification, desktop?: boolean }>(), { desktop: true });
const session = useUserSession();
const windowManager = useWindowManager();
const notifManager = useNotificationManager();

const maxLength = 150;
const { text: desc } = await limitMarkdown(props.notification.description.trim(), maxLength);

async function close() {
    if (!('id' in props.notification)) return;
    if (props.notification.type == "notification") {
        notifManager.remove(props.notification.id);
        if (!session.loggedIn.value) return;
        await $fetch(`/api/notifications/${props.notification.serverId}/read`, { method: "POST" });
    } else {
        if (session.loggedIn.value) await $fetch(`/api/announcements/${props.notification.serverId}/read`, { method: "POST" });
        notifManager.remove(props.notification.id);
    }
}

async function more() {
    if (!('id' in props.notification)) return;
    await close();

    if (props.notification.type == "notification") {
        notifManager.remove(props.notification.id);
        if (!session.loggedIn.value) return;
        await $fetch(`/api/notifications/${props.notification.serverId}/read`, { method: "POST" });
        windowManager.open('notifications', { notificationId: props.notification.serverId });
    } else {
        if (session.loggedIn.value) await $fetch(`/api/announcements/${props.notification.serverId}/read`, { method: "POST" });
        windowManager.open('notifications', { announcementId: props.notification.serverId });
        notifManager.remove(props.notification.id);
    }
}
</script>

<template>
    <div class="notification" v-if="props.notification.type === 'notification'">
        <div class="bar">
            <p>{{ props.notification.title }}</p>
            <button v-if="props.desktop" class="close" @click="close"></button>
        </div>

        <div class="content">
            <Markdown>{{ props.desktop ? desc : props.notification.description }}</Markdown>
            <div class="see-more" v-if="props.desktop">
                <a @click="more">See more...</a>
            </div>
        </div>
    </div>
    <div class="announcement" v-else>
        <div class="bar">
            <p>{{ props.notification.title }}</p>
            <button v-if="props.desktop" class="announcement-close" @click="close"></button>
        </div>
        <p class="from">From <a @click="windowManager.open('profile', { id: props.notification.author!.id })">@{{
            props.notification.author!.username }}</a></p>

        <div class="announcement-content">
            <Markdown>{{ props.desktop ? desc : props.notification.description }}</Markdown>
            <div class="see-more" v-if="props.desktop">
                <a @click="more">See more...</a>
            </div>
        </div>
    </div>
</template>

<style scoped>
.content :deep(p),
.announcement-content :deep(p) {
    margin: 0;
    white-space: pre-line;
}

.announcement {
    background-color: #050505BF;
    border: 2px solid #8E8F90;
    color: var(--color-white);

    display: flex;
    flex-direction: column;
    padding: 5px;

    width: 400px;
    max-width: calc(100vw - 20px);
    height: fit-content;

    .from {
        margin: 0;
        padding: 5px 5px;
        color: var(--color-gray-medium);

        a:hover {
            cursor: pointer;
            text-decoration: underline;
        }
    }
}

.announcement-content {
    background-color: #00000051;
    border: 1px solid var(--color-white);

    padding: 5px;

    :deep(p) {
        margin: 0;
    }

    .see-more {
        display: flex;
        flex-direction: row;
        justify-content: right;
        align-items: center;

        a {
            margin: 0;
        }

        a:hover {
            cursor: pointer;
            text-decoration: underline;
        }
    }
}

.notification {
    border: 2px solid var(--color-border-dark);
    background-color: var(--color-panel-bg);

    display: flex;
    flex-direction: column;
    padding: 5px;

    width: 400px;
    max-width: calc(100vw - 20px);
    height: fit-content;
}

.content {
    background-color: var(--color-white);
    border: 1px solid var(--color-border-dark);

    padding: 5px;

    :deep(p) {
        margin: 0;
    }

    .see-more {
        display: flex;
        flex-direction: row;
        justify-content: right;
        align-items: center;

        a {
            margin: 0;
        }

        a:hover {
            cursor: pointer;
            text-decoration: underline;
        }
    }
}

.bar {
    display: flex;
    flex-direction: row;
    padding: 0 5px;
    justify-content: space-between;

    p {
        margin: 0;
        font-weight: bold;
    }

    .close {
        width: 16px;
        height: 16px;
        background-image: url("~/assets/misc/notificationClose.png");
        background-size: contain;
        border: none;
    }

    .announcement-close {
        width: 16px;
        height: 16px;
        background-image: url("~/assets/window/close.png");
        background-size: contain;
        border: none;
    }
}
</style>