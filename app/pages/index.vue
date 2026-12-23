<script setup lang="ts">
import "./index.css"
import Welcome from '~/apps/welcome.vue';
import Documentation from '~/apps/documentation.vue';
import StartMenu from "~/components/startMenu.vue";
import Taskbar from '~/components/taskbar.vue';
import TaskbarItem from '~/components/taskbarItem.vue';
import BenjiBuddy from "~/components/benjiBuddy.vue";
import AugustBuddy from "~/components/augustBuddy.vue";
import NotificationCard from "~/components/cards/notification.vue";
import MobileShell from '~/components/mobile/mobileShell.vue';
import { APPS } from "~/utils/apps";
import type { PrivateUser } from "~/types/database";
import { onMounted, onBeforeUnmount, nextTick, computed } from "vue";

const {
    windows,
    open,
    isTypeOpen,
    fitAllToScreen,
} = useWindowManager();

const { isMobile } = useMobileMode();

const {
    notifications
} = useNotificationManager();

const route = useRoute();
const { showError } = useErrorHandler();
const settings = useConfiguration("settings");
const mounted = ref(false);
const streamerMode = computed(() => mounted.value && settings.read("streamerMode") === true);

onMounted(() => window.addEventListener("resize", fitAllToScreen));
onBeforeUnmount(() => window.removeEventListener("resize", fitAllToScreen));

onMounted(async () => {
    mounted.value = true;
    await nextTick();

    // callback failures redirect here with an error message
    if (route.query.error) {
        const { error, errorCode, message, ...query } = route.query;
        showError({
            error: error,
            message: String(message),
            statusCode: errorCode ? Number(errorCode) : undefined,
        });
        await navigateTo({ path: route.path, query }, { replace: true });
        return;
    }

    // play the intro cutscene on the very first visit (per browser), never again
    const cutscene = useConfiguration("cutscene");
    if (!cutscene.has("seen")) {
        cutscene.write("seen", true);
        open("cutscene");
    }

    // launch onboarding for logged in users that haven't finished it yet
    const launch = computed(() => pastLaunch());
    const { loggedIn } = useUserSession();
    
    if (loggedIn.value && launch.value) {
        const user = await $fetch<PrivateUser>("/api/user").catch(() => null);
        if (user && !user.onboardedAt) {
            if (!isTypeOpen("onboarding")) open("onboarding");
            return;
        }
    }

    // open welcome for the first app
    const { read } = useConfiguration("welcome");
    // if (!has("openNext")) write("openNext", true);
    if (!read("openNext")) return;
    if (!isTypeOpen("welcome")) open("welcome");
});

const fullscreenWindow = computed(() => windows.value.find((w) => w.fullscreen));
const wallpaperWindow = computed(() => windows.value.find((w) => w.wallpaper));
const overlayWindow = computed(() => fullscreenWindow.value ?? wallpaperWindow.value);
const displayedWindows = computed(() =>
    windows.value.filter((w) => fullscreenWindow.value
        ? w.fullscreen
        // message and dialog boxes opened from a wallpaper window still need to show up
        : (!wallpaperWindow.value || w.wallpaper || w.appId === "message_box" || w.appId === "dialog_box"))
);

const wallpaper = computed(() =>
    wallpaperWindow.value?.wallpaper
    || useConfiguration("settings").read("wallpaperSource")
    || "/wallpaper/default.png"
);
</script>

<template>
    <div :class="{ 'streamer-mode': streamerMode }">
        <MobileShell v-if="isMobile" :wallpaper="wallpaper" />

        <template v-else>
            <ClientOnly>
                <div :style="{ backgroundImage: `url('${wallpaper}')` }" class="wallpaper"></div>
            </ClientOnly>

            <TransitionGroup name="window-spawn" tag="div" class="window-layer">
                <Window v-for="w in displayedWindows"
                    :key="w.id" :instance="w">
                    <Component :is="APPS[w.appId]?.component" :instance="w" v-bind="w.props" />
                </Window>
            </TransitionGroup>

            <Taskbar v-if="!overlayWindow">
                <template v-for="w in windows" :key="w.id">
                    <TaskbarItem v-if="!w.tool" :instance="w" />
                </template>
            </Taskbar>

            <ClientOnly v-if="!overlayWindow">
                <Snow v-if="settings.read('showSnow')" />
                <BenjiBuddy v-if="settings.read('showBuddies')" />
                <AugustBuddy v-if="settings.read('showBuddies')" />
            </ClientOnly>
        </template>

        <ClientOnly>
            <NotificationShim>
                <NotificationCard v-for="notification in notifications" :key="notification.id" :notification="notification"></NotificationCard>
            </NotificationShim>
        </ClientOnly>
    </div>
</template>

<style scoped>
.wallpaper {
    width: 100vw;
    height: 100vw;
    background-size: contain;
}
</style>