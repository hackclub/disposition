<script setup lang="ts">
import "~/assets/styles/mobile.scss";
import type { WindowInstance } from "~/types/window";
import { APPS } from "~/utils/apps";
import { ICONS } from "~/registry/icons";
import backIcon from "~/assets/icons/mobile-back.svg";
import closeIcon from "~/assets/icons/mobile-close.svg";
import homeIcon from "~/assets/icons/mobile-home.svg";
import recentsIcon from "~/assets/icons/mobile-recents.svg";
import guestProfile from "~/assets/misc/pfp.png";

const props = withDefaults(defineProps<{ wallpaper?: string }>(), {
    wallpaper: "/wallpaper/default.png",
});

const manager = useWindowManager();
const { windows } = manager;
const settings = useConfiguration("settings");
const session = useUserSession();
const { loggedIn, user } = session;
const { data: balance, refresh: refreshBalance } = await useFetch<number>("/api/user/balance", { key: "balance" });
const accountAvatar = ref(guestProfile);

watch(loggedIn, (signedIn) => {
    if (signedIn) void refreshBalance();
});

watch(
    () => loggedIn.value && user.value?.slackId ? user.value.slackId : undefined,
    async (slackId, _previous, onCleanup) => {
        let current = true;
        onCleanup(() => current = false);
        accountAvatar.value = guestProfile;
        if (!slackId) return;

        const avatar = await getUserInfo(slackId)
            .then((info) => info.imageUrl)
            .catch(() => guestProfile);
        if (current) accountAvatar.value = avatar || guestProfile;
    },
    { immediate: true },
);

const activeAppId = ref<string | null>(null);
const appHistory = ref<string[]>([]);
const drawerOpen = ref(false);
const recentsOpen = ref(false);
const now = ref(new Date());
const hintVisible = ref(false);

let hintTimer: ReturnType<typeof setTimeout> | undefined;
let drawerOpened = false;
let hintDismissed = false;
let drawerCycles = 0;
const tapTimes: number[] = [];

// The drawer stays mounted and is driven by a 0..1 progress so a swipe can
// move it with the finger instead of playing a fixed transition.
const drawerProgress = ref(0);
const drawerDragging = ref(false);
const drawerEl = ref<HTMLElement | null>(null);

let drawerFrame = 0;
let pendingDrawerProgress = 0;

function setDrawerProgress(value: number) {
    pendingDrawerProgress = Math.min(1, Math.max(0, value));
    if (drawerFrame) return;
    drawerFrame = window.requestAnimationFrame(() => {
        drawerFrame = 0;
        drawerProgress.value = pendingDrawerProgress;
    });
}

function flushDrawerProgress() {
    if (drawerFrame) {
        window.cancelAnimationFrame(drawerFrame);
        drawerFrame = 0;
    }
    drawerProgress.value = pendingDrawerProgress;
}

const launch = computed(() => pastLaunch());

const visibleApps = computed(() =>
    Object.values(APPS).filter((app) =>
        !app.tool
        && !app.hidden
        && !(app.hiddenUntilLaunch && !launch.value)
        && !(app.hiddenAfterLaunch && launch.value)
        && !(app.hiddenUntilSignedIn && !loggedIn.value)
        && !(app.hiddenUnlessPermissions && !app.hiddenUnlessPermissions.some(perm => hasPermissions([perm])))
    )
);

const appWindows = computed(() => windows.value.filter((window) => !window.tool));
const toolWindows = computed(() =>
    windows.value.filter((window) => window.tool).sort((a, b) => a.z - b.z)
);
const topTool = computed(() => toolWindows.value[toolWindows.value.length - 1] ?? null);
const recents = computed(() => [...appWindows.value].sort((a, b) => b.z - a.z));

const wallpaper = computed(() =>
    props.wallpaper
    || settings.read("wallpaperSource")
    || "/wallpaper/default.png"
);

const timeText = computed(() =>
    now.value.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
);
const dateText = computed(() =>
    now.value.toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" })
);

function haptic(duration = 8) {
    if (!import.meta.client || !("vibrate" in navigator)) return;
    try {
        navigator.vibrate(duration);
    } catch {}
}

function hideHint() {
    hintVisible.value = false;
    if (hintTimer) clearTimeout(hintTimer);
}

function showHint() {
    if (hintDismissed) return;
    hintVisible.value = true;
    if (hintTimer) clearTimeout(hintTimer);
    hintTimer = setTimeout(() => hintVisible.value = false, 4200);
}

// three quick taps on the wallpaper also reveal the hint
function registerTap() {
    const time = Date.now();
    tapTimes.push(time);
    while (tapTimes.length && time - tapTimes[0]! > 900) tapTimes.shift();

    if (tapTimes.length >= 3) {
        tapTimes.length = 0;
        showHint();
    }
}

function closeDrawer() {
    if (!drawerOpen.value) return;
    drawerOpen.value = false;
    drawerDragging.value = false;
    hideHint();

    if (drawerFrame) {
        window.cancelAnimationFrame(drawerFrame);
        drawerFrame = 0;
    }
    pendingDrawerProgress = 0;
    drawerProgress.value = 0;

    if (!drawerOpened) return;
    drawerOpened = false;

    // after a couple of open/close cycles the user clearly knows the gesture
    drawerCycles += 1;
    if (drawerCycles >= 2) hintDismissed = true;
}

// One extra history entry lets the hardware back button drive the mobile UI
// instead of leaving the page. It is pushed lazily and re-armed after each use.
let sentinel = false;
function ensureSentinel() {
    if (sentinel || !import.meta.client) return;
    history.pushState({ ...(history.state ?? {}), dispositionMobile: true }, "");
    sentinel = true;
}

function activateApp(id: string, record = true) {
    if (activeAppId.value === id) {
        closeDrawer();
        recentsOpen.value = false;
        return;
    }

    if (record && activeAppId.value && appWindows.value.some((window) => window.id === activeAppId.value)) {
        appHistory.value.push(activeAppId.value);
    }

    activeAppId.value = id;
    closeDrawer();
    recentsOpen.value = false;
    ensureSentinel();
}

function openApp(appId: string) {
    haptic();
    closeDrawer();

    const existing = [...appWindows.value]
        .filter((window) => window.appId === appId)
        .sort((a, b) => b.z - a.z)[0];

    if (existing) {
        manager.restore(existing.id);
        manager.focus(existing.id);
        activateApp(existing.id);
        return;
    }

    manager.open(appId);
    ensureSentinel();
}

function openTool(appId: string) {
    haptic();
    closeDrawer();
    manager.open(appId);
    ensureSentinel();
}

function openRecents() {
    if (recentsOpen.value) return;
    haptic();
    closeDrawer();
    resetRecentDrag();
    recentsOpen.value = true;
    ensureSentinel();
}

function dismissAllTools() {
    for (const tool of [...toolWindows.value].reverse()) {
        dismissTool(tool);
    }
}

function goHome() {
    haptic();

    const alreadyHome = !activeAppId.value && !drawerOpen.value && !recentsOpen.value && !topTool.value;
    if (alreadyHome) {
        showHint();
        return;
    }

    closeDrawer();
    resetRecentDrag();
    recentsOpen.value = false;
    hideHint();
    dismissAllTools();
    activeAppId.value = null;
    appHistory.value = [];
}

function dismissTool(tool: WindowInstance) {
    if (tool.appId === "dialog_box" && typeof tool.props?.callback === "function") {
        try {
            tool.props.callback(false);
        } catch {
            // a dialog callback is app code; never let it block closing
        }
    }
    manager.close(tool.id);
}

function dismissTopTool() {
    const tool = topTool.value;
    if (tool) dismissTool(tool);
}

function goBack(): boolean {
    haptic();

    if (recentsOpen.value) {
        resetRecentDrag();
        recentsOpen.value = false;
        return true;
    }

    if (drawerOpen.value) {
        closeDrawer();
        return true;
    }

    if (topTool.value) {
        dismissTopTool();
        return true;
    }

    if (activeAppId.value) {
        let previous: string | null = null;
        while (appHistory.value.length) {
            const id = appHistory.value.pop()!;
            if (appWindows.value.some((window) => window.id === id)) {
                previous = id;
                break;
            }
        }

        activeAppId.value = previous;
        if (!previous) appHistory.value = [];
        return true;
    }

    return false;
}

function selectRecent(id: string) {
    if (ignoreClick) return;
    haptic();
    const window = appWindows.value.find((candidate) => candidate.id === id);
    if (!window) return;

    dismissAllTools();
    manager.restore(id);
    manager.focus(id);
    activateApp(id);
    resetRecentDrag();
    recentsOpen.value = false;
}

function closeRecent(id: string) {
    haptic();
    manager.close(id);
}

function closeRecents() {
    resetRecentDrag();
    recentsOpen.value = false;
}

// Recents: cards are swiped sideways and follow the finger.
const dragId = ref<string | null>(null);
const dragX = ref(0);
const dragActive = ref(false);
const removingId = ref<string | null>(null);

let dragStartX = 0;
let dragStartY = 0;
let dragPointerId = -1;
let dragElement: HTMLElement | null = null;
let dragFrame = 0;
let pendingX = 0;
let ignoreClick = false;

function recentStyle(window: WindowInstance) {
    if (dragId.value !== window.id) return undefined;
    const x = dragX.value;
    return {
        transform: `translateX(${x}px)`,
        opacity: removingId.value === window.id ? 0 : Math.max(0.35, 1 - Math.abs(x) / 420),
    };
}

function startRecentSwipe(event: PointerEvent, id: string) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    dragId.value = id;
    dragX.value = 0;
    dragActive.value = false;
    removingId.value = null;
    pendingX = 0;
    dragStartX = event.clientX;
    dragStartY = event.clientY;
    dragPointerId = event.pointerId;
    dragElement = event.currentTarget as HTMLElement;
}

function moveRecentSwipe(event: PointerEvent) {
    if (!dragId.value || event.pointerId !== dragPointerId) return;
    const dx = event.clientX - dragStartX;
    const dy = event.clientY - dragStartY;

    // let the list scroll vertically; only take over sideways movement
    if (!dragActive.value) {
        if (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(dy)) return;
        dragActive.value = true;
        ignoreClick = true;
        dragElement?.setPointerCapture(event.pointerId);
    }

    // one reactive update per frame keeps the drag as smooth as the drawer
    pendingX = dx;
    if (!dragFrame) {
        dragFrame = window.requestAnimationFrame(() => {
            dragFrame = 0;
            dragX.value = pendingX;
        });
    }
}

function flushRecentDrag() {
    if (dragFrame) {
        window.cancelAnimationFrame(dragFrame);
        dragFrame = 0;
    }
    dragX.value = pendingX;
}

function endRecentSwipe(event: PointerEvent) {
    if (!dragId.value || event.pointerId !== dragPointerId) return;

    const id = dragId.value;
    const width = dragElement?.offsetWidth ?? 320;
    const threshold = Math.min(120, width * 0.32);

    if (dragActive.value) flushRecentDrag();

    if (dragActive.value && Math.abs(dragX.value) > threshold) {
        const direction = Math.sign(dragX.value) || 1;
        dragActive.value = false;
        removingId.value = id;
        dragX.value = direction * (width + 120);

        window.setTimeout(() => {
            manager.close(id);
            removingId.value = null;
            dragId.value = null;
            dragX.value = 0;
        }, 300);
    } else {
        dragActive.value = false;
        dragX.value = 0;
    }

    dragPointerId = -1;
    dragElement = null;
    if (ignoreClick) window.setTimeout(() => ignoreClick = false, 350);
}

function resetRecentDrag() {
    flushRecentDrag();
    dragId.value = null;
    dragX.value = 0;
    dragActive.value = false;
    removingId.value = null;
    dragPointerId = -1;
    dragElement = null;
}

function isBox(window: WindowInstance) {
    return window.appId === "message_box" || window.appId === "dialog_box";
}

async function logout() {
    haptic();
    await session.clear();
    closeDrawer();
}

// Swipe up anywhere on the wallpaper drags the drawer with the finger.
let swipeStart: { x: number; y: number } | null = null;

function drawerHeight() {
    return drawerEl.value?.offsetHeight || window.innerHeight;
}

function settleDrawer() {
    if (!drawerDragging.value) return;
    drawerDragging.value = false;
    flushDrawerProgress();

    if (drawerProgress.value > 0.28) {
        haptic();
        drawerOpened = true;
        drawerProgress.value = 1;
        ensureSentinel();
    } else {
        drawerOpen.value = false;
        drawerOpened = false;
        drawerProgress.value = 0;
    }
}

function onHomePointerDown(event: PointerEvent) {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    swipeStart = { x: event.clientX, y: event.clientY };
}

function onHomePointerMove(event: PointerEvent) {
    if (!swipeStart) return;

    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;

    if (!drawerDragging.value) {
        // only take over clearly upward swipes, and only once they start
        if (dy > -12 || Math.abs(dy) <= Math.abs(dx)) return;
        drawerDragging.value = true;
        drawerOpen.value = true;
        hideHint();
        (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
    }

    setDrawerProgress(-dy / drawerHeight());
}

function onHomePointerUp(event: PointerEvent) {
    if (!swipeStart) return;

    const dx = event.clientX - swipeStart.x;
    const dy = event.clientY - swipeStart.y;
    swipeStart = null;

    if (drawerDragging.value) {
        settleDrawer();
        return;
    }

    if (Math.abs(dx) < 12 && Math.abs(dy) < 12) registerTap();
}

function onHomePointerCancel() {
    swipeStart = null;
    settleDrawer();
}

const knownApps = new Set<string>();

watch(windows, (list) => {
    const present = new Set(list.map((window) => window.id));
    for (const id of knownApps) {
        if (!present.has(id)) knownApps.delete(id);
    }

    for (const window of list) {
        if (window.tool || knownApps.has(window.id)) continue;
        knownApps.add(window.id);
        activateApp(window.id);
    }

    if (activeAppId.value && !present.has(activeAppId.value)) {
        let previous: string | null = null;
        while (appHistory.value.length) {
            const id = appHistory.value.pop()!;
            if (present.has(id)) {
                previous = id;
                break;
            }
        }
        activeAppId.value = previous;
    }
}, { deep: true, immediate: true });

watch(() => topTool.value?.id, (id) => {
    if (id) ensureSentinel();
});

function onPopState() {
    sentinel = false;
    if (goBack()) ensureSentinel();
}

let clock: ReturnType<typeof setInterval> | undefined;

onMounted(() => {
    now.value = new Date();
    clock = setInterval(() => now.value = new Date(), 1000);
    window.addEventListener("popstate", onPopState);
});

onBeforeUnmount(() => {
    if (clock) clearInterval(clock);
    window.removeEventListener("popstate", onPopState);
});
</script>

<template>
    <div class="mobile-shell">
        <div class="mobile-apps">
            <div v-for="window in appWindows" :key="window.id" v-show="window.id === activeAppId" class="mobile-app">
                <Component :is="APPS[window.appId]?.component" :instance="window" v-bind="window.props" />
            </div>
        </div>

        <Transition name="mobile-home">
            <section v-if="!activeAppId" class="mobile-home" :style="{ backgroundImage: `url('${wallpaper}')` }"
                @pointerdown="onHomePointerDown" @pointermove="onHomePointerMove"
                @pointerup="onHomePointerUp" @pointercancel="onHomePointerCancel">
                <div class="home-shade"></div>

                <div class="home-clock">
                    <time :datetime="now.toISOString()">{{ timeText }}</time>
                    <p>{{ dateText }}</p>
                    <div v-if="loggedIn && balance !== null && balance !== undefined" class="home-balance">
                        <img src="~/assets/icons/coin.png" alt="" />
                        <span>{{ balance }}</span>
                    </div>
                </div>

                <Transition name="hint">
                    <div v-if="hintVisible" class="hint-bubble" role="status">
                        Swipe up for apps
                    </div>
                </Transition>
            </section>
        </Transition>

        <div v-if="topTool" class="tool-backdrop" @click="dismissTopTool"></div>

        <TransitionGroup name="message-box" tag="div" class="tool-layer">
            <div v-for="tool in toolWindows" :key="tool.id" v-show="tool.id === topTool?.id" class="mobile-tool"
                :class="{ fullscreen: tool.fullscreen, box: isBox(tool), 'has-wallpaper': !!tool.wallpaper }"
                :style="tool.wallpaper ? { backgroundImage: `url('${tool.wallpaper}')` } : undefined">
                <header v-if="!tool.fullscreen" class="tool-bar">
                    <button v-if="!isBox(tool)" class="tool-back" aria-label="Back" @click="dismissTool(tool)">
                        <img class="mobile-icon" :src="backIcon" alt="" />
                    </button>

                    <strong>{{ tool.title }}</strong>

                    <button class="tool-close" aria-label="Close" @click="dismissTool(tool)">
                        <img class="mobile-icon" :src="closeIcon" alt="" />
                    </button>
                </header>

                <div class="mobile-tool-body">
                    <Component :is="APPS[tool.appId]?.component" :instance="tool" v-bind="tool.props" />
                </div>
            </div>
        </TransitionGroup>

        <div class="drawer-scrim" :class="{ open: drawerOpen, dragging: drawerDragging }"
            :style="{ opacity: drawerProgress }" @click="closeDrawer"></div>

        <section ref="drawerEl" class="mobile-drawer"
            :class="{ open: drawerOpen, dragging: drawerDragging }"
            :style="{ transform: `translateY(${(1 - drawerProgress) * 100}%)` }"
            :aria-hidden="!drawerOpen" :inert="!drawerOpen" aria-label="App drawer">
            <header class="drawer-head">
                <h1>Applications</h1>
                <div class="drawer-actions">
                    <button class="drawer-close" aria-label="Close" @click="closeDrawer">
                        <img class="mobile-icon" :src="closeIcon" alt="" />
                    </button>
                </div>
            </header>

            <div class="drawer-list">
                <button v-for="app in visibleApps" :key="app.appId" class="drawer-app" @click="openApp(app.appId)">
                    <span class="drawer-icon">
                        <img v-if="ICONS[app.appId]" :src="ICONS[app.appId]" alt="" />
                        <span v-else class="drawer-fallback">{{ app.title.charAt(0) }}</span>
                    </span>
                    <span class="drawer-label">{{ app.title }}</span>
                </button>
            </div>

            <footer class="drawer-foot">
                <button class="drawer-system drawer-info" type="button" aria-label="DispoVer" title="DispoVer"
                    @click="openTool('winver')">
                    <img src="~/assets/icons/info.png" alt="" />
                </button>
                <button class="drawer-system drawer-run" type="button" aria-label="DispoRun" title="DispoRun"
                    @click="openApp('run')">
                    <img :src="ICONS.run" alt="" />
                </button>
                <button v-if="loggedIn" class="drawer-system drawer-account" @click="logout">
                    <span>Log out{{ user?.username ? ` @${user.username}` : "" }}</span>
                    <img :src="accountAvatar" alt="" />
                </button>
                <button v-else class="drawer-system drawer-account" @click="openTool('auth')">
                    <span>Log in</span>
                    <img :src="accountAvatar" alt="" />
                </button>
            </footer>
        </section>

        <Transition name="fade">
            <section v-if="recentsOpen" class="recents" aria-label="Recent apps">
                <header class="recents-head">
                    <h1>Recent apps</h1>
                    <button class="recents-close" @click="closeRecents">
                        <img class="mobile-icon" :src="closeIcon" alt="" />
                    </button>
                </header>

                <div v-if="recents.length" class="recents-list">
                    <article v-for="window in recents" :key="window.id" class="recent-card"
                        :class="{ dragging: dragId === window.id && dragActive, dismissing: removingId === window.id }"
                        :style="recentStyle(window)" role="button" tabindex="0"
                        @pointerdown="startRecentSwipe($event, window.id)"
                        @pointermove="moveRecentSwipe" @pointerup="endRecentSwipe"
                        @pointercancel="endRecentSwipe" @click="selectRecent(window.id)"
                        @keydown.enter="selectRecent(window.id)">
                        <div class="recent-bar">
                            <span class="recent-icon">
                                <img v-if="ICONS[window.appId]" :src="ICONS[window.appId]" alt="" />
                                <span v-else>{{ window.title.charAt(0) }}</span>
                            </span>

                            <strong>{{ window.title }}</strong>

                            <button class="recent-close" aria-label="Close app"
                                @pointerdown.stop @keydown.stop @click.stop="closeRecent(window.id)">
                                <img class="mobile-icon" :src="closeIcon" alt="" />
                            </button>
                        </div>

                        <div class="recent-body">
                            <img v-if="ICONS[window.appId]" :src="ICONS[window.appId]" alt="" />
                            <span>{{ window.title }}</span>
                        </div>
                    </article>
                </div>

                <p v-else class="recents-empty">
                    No apps open. Swipe up on the home screen to launch one.
                </p>
            </section>
        </Transition>

        <nav class="mobile-nav" aria-label="System navigation">
            <button class="nav-back" aria-label="Back" @click="goBack">
                <img class="mobile-icon" :src="backIcon" alt="" />
            </button>

            <button class="nav-home" aria-label="Home" @click="goHome">
                <img class="mobile-icon" :src="homeIcon" alt="" />
            </button>

            <button class="nav-recents" aria-label="Recent apps" @click="openRecents">
                <img class="mobile-icon" :src="recentsIcon" alt="" />
            </button>
        </nav>
    </div>
</template>

<style scoped lang="scss">
@use "../../assets/styles/mixins" as *;

// The shell reuses the desktop app chrome: dark gradient title bars, grey
// 2px borders, light panels and the same gradient buttons.
.mobile-shell {
    position: fixed;
    inset: 0;
    width: 100vw;
    height: 100dvh;
    overflow: hidden;
    background: var(--color-black, #000);
    color: var(--color-white, #fff);
    font-family: 'Fira Sans', sans-serif;
    overscroll-behavior: none;
    touch-action: manipulation;
    @include tap-highlight-none;

    button {
        font-family: inherit;
        -webkit-tap-highlight-color: transparent;
    }

    .mobile-icon {
        width: 24px;
        height: 24px;
    }
}

.mobile-apps {
    position: absolute;
    inset: 0;
}

.mobile-app {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--color-white, #fff);
    padding-top: env(safe-area-inset-top);
    padding-bottom: calc(#{$mobile-nav-height} + env(safe-area-inset-bottom));
}

.mobile-home {
    position: absolute;
    inset: 0;
    overflow: hidden;
    background-color: #111318;
    background-size: cover;
    background-position: center;
    touch-action: none;
    user-select: none;

    .home-shade {
        position: absolute;
        inset: 0;
        background: linear-gradient(180deg, rgba(0, 0, 0, 0.35), rgba(0, 0, 0, 0.08) 30%, rgba(0, 0, 0, 0.08) 55%, rgba(0, 0, 0, 0.7));
    }

    .home-balance {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        margin-top: 16px;
        font-size: 18px;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;

        img {
            width: 24px;
            height: 24px;
            object-fit: contain;
        }
    }

    .home-clock {
        position: absolute;
        top: 44%;
        left: 0;
        right: 0;
        transform: translateY(-50%);
        text-align: center;
        color: #fff;
        text-shadow: 0 2px 24px rgba(0, 0, 0, 0.45);

        time {
            display: block;
            font-family: 'Joan', serif;
            font-size: clamp(64px, 20vw, 112px);
            font-weight: 200;
            letter-spacing: -0.05em;
            line-height: 0.95;
            font-variant-numeric: tabular-nums;
        }

        p {
            margin: 12px 0 0;
            color: var(--color-white, #fff);
            font-size: 14px;
            font-weight: 500;
            letter-spacing: 0.04em;
            text-transform: uppercase;
            opacity: 0.9;
        }
    }

    .hint-bubble {
        position: absolute;
        left: 50%;
        bottom: calc(#{$mobile-nav-height} + 30px + env(safe-area-inset-bottom));
        z-index: 150;
        max-width: calc(100vw - 56px);
        padding: 10px 16px;
        transform: translateX(-50%);
        border: 2px solid var(--color-border-dark, #797979);
        border-radius: $mobile-radius;
        background: var(--color-bg-light, #f2f2f2);
        color: var(--color-black, #000);
        font-size: 13px;
        letter-spacing: 0.02em;
        text-align: center;
        box-shadow: 4px 4px 0 var(--color-shadow-dark, #0000006d);
        pointer-events: none;

        &::after {
            content: "";
            position: absolute;
            left: 50%;
            bottom: -6px;
            width: 8px;
            height: 8px;
            transform: translateX(-50%) rotate(45deg);
            background: var(--color-bg-light, #f2f2f2);
            border-right: 2px solid var(--color-border-dark, #797979);
            border-bottom: 2px solid var(--color-border-dark, #797979);
        }
    }
}

.mobile-home-enter-active,
.mobile-home-leave-active {
    transition: opacity 200ms $mobile-ease, transform 240ms $mobile-ease;
}

.mobile-home-enter-from,
.mobile-home-leave-to {
    opacity: 0;
    transform: scale(1.03);
}

.hint-enter-active,
.hint-leave-active {
    transition: opacity 200ms $mobile-ease, transform 220ms $mobile-ease;
}

.hint-enter-from,
.hint-leave-to {
    opacity: 0;
    transform: translate(-50%, 10px);
}

.tool-backdrop {
    position: absolute;
    inset: 0;
    z-index: 110;
    background: rgba(0, 0, 0, 0.6);
}

.tool-layer {
    position: absolute;
    inset: 0;
    z-index: 120;
    pointer-events: none;
}

.mobile-tool.box.message-box-enter-active,
.mobile-tool.box.message-box-leave-active {
    transition: opacity 180ms $mobile-ease, transform 180ms $mobile-ease;
}

.mobile-tool.box.message-box-enter-from,
.mobile-tool.box.message-box-leave-to {
    opacity: 0;
    transform: translate(-50%, -50%) scale(0.96) translateY(6px);
}

.mobile-tool {
    position: absolute;
    inset: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    pointer-events: auto;
    background-color: var(--color-bg-light, #f2f2f2);
    background-size: cover;
    background-position: center;
    padding-top: env(safe-area-inset-top);
    padding-bottom: calc(#{$mobile-nav-height} + env(safe-area-inset-bottom));

    &.fullscreen {
        padding-top: env(safe-area-inset-top);
        padding-bottom: calc(#{$mobile-nav-height} + env(safe-area-inset-bottom));
        background-color: var(--color-black, #000);
    }

    // message/dialog boxes keep the desktop window frame
    &.box {
        inset: auto;
        top: 50%;
        left: 50%;
        transform: translate(-50%, -50%);
        width: min(360px, calc(100vw - 32px));
        height: auto;
        max-height: calc(100dvh - 120px);
        padding: 0;
        overflow: hidden;
        border: 2px solid var(--color-border-dark, #797979);
        border-radius: $mobile-radius $mobile-radius 0 0;
        background-color: var(--color-white, #fff);
        box-shadow: 4px 4px 0 var(--color-shadow-dark, #0000006d);

        .tool-bar {
        	padding: 0 1em;
            justify-content: center;
        }

        .tool-close {
            display: none;
        }
    }

    &.has-wallpaper .mobile-tool-body {
        background: transparent;
    }

    &.box .mobile-tool-body {
        flex: 0 1 auto;
        min-height: 150px;
        max-height: calc(100dvh - 220px);
        overflow-y: auto;
        background: var(--color-white, #fff);
    }
}

.tool-bar {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    padding: 0 4px;
    background: linear-gradient(180deg, var(--color-gradient-dark, #525252) 0%, var(--color-black, #000) 100%);
    color: var(--color-white, #fff);
    border-bottom: 2px solid var(--color-border-dark, #797979);

    strong {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-family: 'Fira Sans', sans-serif;
        font-size: 15px;
        font-weight: 500;
    }
}

.tool-back,
.tool-close {
    @include touch-target(44px);
    border: none;
    border-radius: 0;
    background: transparent;
    color: var(--color-white, #fff);
    @include touch-press(0.9);
}

.mobile-tool-body {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    background: var(--color-white, #fff);
}

.drawer-scrim {
    position: absolute;
    inset: 0;
    z-index: 170;
    background: rgba(0, 0, 0, 0.6);
    opacity: 0;
    pointer-events: none;
    transition: opacity 220ms $mobile-ease;

    &.open {
        pointer-events: auto;
    }

    &.dragging {
        transition: none;
    }
}

.mobile-drawer {
    position: absolute;
    top: env(safe-area-inset-top);
    left: 0;
    right: 0;
    bottom: calc(#{$mobile-nav-height} + env(safe-area-inset-bottom));
    z-index: 180;
    display: flex;
    flex-direction: column;
    padding: 0 10px 8px;
    color: var(--color-white, #fff);
    background: linear-gradient(0deg, var(--color-menu-gradient-top, #525252) 0%, var(--color-menu-gradient-bottom, #050505) 100%);
    border: 2px solid var(--color-border-dark, #797979);
    border-bottom: none;
    border-top-left-radius: $mobile-radius;
    border-top-right-radius: $mobile-radius;
    will-change: transform;
    transition: transform 260ms $mobile-ease;

    &.dragging {
        transition: none;
    }

    .drawer-head {
        flex: 0 0 auto;
        display: flex;
        align-items: center;
        justify-content: space-between;
        width: 100%;
        max-width: 640px;
        margin-inline: auto;
        padding: 6px 4px 9px;
        border-bottom: 1px solid var(--color-border-dark, #797979);

        h1 {
            margin: 0;
            font-size: clamp(18px, 3.2vw, 24px);
            font-weight: 500;
            letter-spacing: 0.02em;
        }

        .drawer-actions {
            display: flex;
            align-items: center;
            gap: 8px;

            span {
                color: var(--color-gray-light, #d7d7d7);
                font-size: 12px;
            }
        }
    }

    .drawer-close {
        @include touch-target(36px);
        padding: 0;
        border: none;
        border-radius: 0;
        background: transparent;
        color: var(--color-white, #fff);
        @include touch-press(0.9);

        .mobile-icon {
            width: clamp(18px, 4vw, 22px);
            height: clamp(18px, 4vw, 22px);
        }
    }

    // Same shape as the desktop start menu: a white bordered list of rows.
    .drawer-list {
        @include scroll-area;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
        width: 100%;
        max-width: 640px;
        margin: 12px auto;
        padding: 6px;
        background: var(--color-white, #fff);
        border: 2px solid var(--color-border-dark, #797979);
        border-radius: $mobile-radius;
        color: var(--color-black, #000);
    }

    .drawer-app {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: clamp(12px, 2.4vw, 20px);
        width: 100%;
        padding: clamp(8px, 1.6vw, 14px) clamp(10px, 2vw, 18px);
        border: none;
        border-radius: $mobile-radius;
        background: transparent;
        color: var(--color-black, #000);
        font-size: clamp(16px, 3.6vw, 20px);
        text-align: left;
        @include touch-press(0.98);

        @media (hover: hover) {
            &:hover {
                background: var(--color-gray-900, #111);
                color: var(--color-white, #fff);
            }
        }

        &:active {
            background: var(--color-gray-900, #111);
            color: var(--color-white, #fff);
        }
    }

    .drawer-icon {
        display: grid;
        place-items: center;
        flex: 0 0 auto;
        width: clamp(36px, 8vw, 56px);
        height: clamp(36px, 8vw, 56px);
        overflow: hidden;
        border-radius: $mobile-radius;
        background: transparent;
        filter: drop-shadow(0 0 4px #0000006d);
        box-shadow: none;

        img {
            width: 100%;
            height: 100%;
            object-fit: contain;
        }
    }

    .drawer-fallback {
        display: grid;
        place-items: center;
        flex: 0 0 auto;
        width: clamp(36px, 8vw, 56px);
        height: clamp(36px, 8vw, 56px);
        border-radius: $mobile-radius;
        background: var(--color-gray-800, #333);
        color: var(--color-white, #fff);
        font-size: clamp(18px, 4vw, 28px);
        font-weight: 500;
    }

    .drawer-label {
        max-width: 100%;
        color: inherit;
        font-size: inherit;
        line-height: 1.2;
        text-align: left;
        @include line-clamp(2);
    }

    .drawer-foot {
        display: flex;
        gap: 6px;
        width: 100%;
        max-width: 640px;
        margin-top: 2px;
        margin-inline: auto;
        padding-top: 8px;
        border-top: 1px solid var(--color-border-dark, #797979);
    }

    .drawer-system {
        flex: 1;
        @include touch-target(40px);
        min-height: clamp(40px, 7vw, 52px);
        font-size: clamp(13px, 2.4vw, 16px);
        @include touch-press(0.97);
    }

    .drawer-info {
        flex: 0 0 44px;
        width: 44px;
        min-width: 44px;
        min-height: 44px;
        padding: 0;
        display: grid;
        place-items: center;
        background: transparent;
        border: none;

        img {
            width: 24px;
            height: 24px;
            object-fit: contain;
        }
    }

    .drawer-account {
        display: flex;
        align-items: center;
        justify-content: flex-end;
        gap: 16px;
        min-width: 0;
        min-height: 44px;
        padding: 4px 10px;
        background: transparent;
        border: none;
        color: var(--color-white, #fff);
        text-align: left;

        span {
            min-width: 0;
            overflow: hidden;
            text-overflow: ellipsis;
            white-space: nowrap;
        }

        img {
            flex: 0 0 32px;
            width: 32px;
            height: 32px;
            border-radius: 50%;
            object-fit: cover;
        }
    }

    .drawer-run {
        flex: 0 0 44px;
        width: 44px;
        min-width: 44px;
        min-height: 44px;
        padding: 0;
        background: transparent;
        color: white;
        border: none;

        img {
            width: 28px;
            height: 28px;
            object-fit: contain;
        }
    }
}

.fade-enter-active,
.fade-leave-active {
    transition: opacity 180ms $mobile-ease;
}

.fade-enter-from,
.fade-leave-to {
    opacity: 0;
}

.recents {
    position: absolute;
    inset: 0;
    z-index: 190;
    display: flex;
    flex-direction: column;
    padding: env(safe-area-inset-top) 12px calc(#{$mobile-nav-height} + 12px + env(safe-area-inset-bottom));
    color: var(--color-white, #fff);
    background: linear-gradient(0deg, var(--color-menu-gradient-top, #525252) 0%, var(--color-menu-gradient-bottom, #050505) 100%);
}

.recents-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 2px 10px;
    border-bottom: 2px solid var(--color-border-dark, #797979);

    h1 {
        margin: 0;
        font-size: 18px;
        font-weight: 500;
    }
}

.recents-close {
    @include touch-target(36px);
    padding: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    color: var(--color-white, #fff);
    @include touch-press(0.9);

    .mobile-icon {
        width: clamp(18px, 4vw, 22px);
        height: clamp(18px, 4vw, 22px);
    }
}

.recents-list {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 0 20px;
    overflow-y: auto;
    overscroll-behavior: contain;
    -webkit-overflow-scrolling: touch;
    touch-action: pan-y;
}

.recent-card {
    position: relative;
    flex: 0 0 auto;
    width: 100%;
    max-width: 460px;
    margin: 0 auto;
    overflow: hidden;
    border: 2px solid var(--color-border-dark, #797979);
    border-radius: $mobile-radius $mobile-radius 0 0;
    background: var(--color-bg-light, #f2f2f2);
    box-shadow: 4px 4px 0 var(--color-shadow-dark, #0000006d);
    color: var(--color-black, #000);
    cursor: pointer;
    touch-action: pan-y;
    user-select: none;
    transition: transform 260ms $mobile-ease, opacity 220ms $mobile-ease;
    will-change: transform;

    &.dragging {
        transition: none;
    }

    &.dismissing {
        opacity: 0;
    }
}

.recent-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    height: 40px;
    padding: 0 4px 0 8px;
    background: linear-gradient(180deg, var(--color-gradient-dark, #525252) 0%, var(--color-black, #000) 100%);
    border-bottom: 2px solid var(--color-border-dark, #797979);
    color: var(--color-white, #fff);

    strong {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        font-size: 15px;
        font-weight: 500;
    }
}

.recent-icon {
    display: grid;
    place-items: center;
    width: 28px;
    height: 28px;
    flex: 0 0 28px;
    overflow: hidden;
    border-radius: $mobile-radius;

    img {
        width: 28px;
        height: 28px;
        object-fit: contain;
    }

    > span {
        font-size: 14px;
        font-weight: 500;
    }
}

.recent-close {
    @include touch-target(36px);
    padding: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    color: #fff;
    @include touch-press(0.9);

    .mobile-icon {
        width: 18px;
        height: 18px;
    }
}

.recent-body {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    height: 128px;
    background: var(--color-white, #fff);
    color: var(--color-gray-dark, #777);

    img {
        width: 56px;
        height: 56px;
        object-fit: contain;
        opacity: 0.35;
    }

    span {
        font-size: 12px;
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }
}

.recents-empty {
    margin: auto;
    max-width: 260px;
    text-align: center;
    color: var(--color-gray-light, #d7d7d7);
}

.mobile-nav {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 200;
    display: flex;
    align-items: center;
    justify-content: space-between;
    height: calc(#{$mobile-nav-height} + env(safe-area-inset-bottom));
    padding: 0 12px env(safe-area-inset-bottom);
    background: linear-gradient(180deg, var(--color-gradient-dark-top, #525252) 0%, var(--color-gradient-dark-bottom, #000) 100%);
    border-top: 2px solid var(--color-border-dark, #797979);

    button {
        @include touch-target(48px);
        border: none;
        border-radius: 0;
        background: transparent;
        color: var(--color-white, #fff);
        width: 100%;
        @include touch-press(0.92);

        &:active {
            color: var(--color-white, #fff);
            background: rgba(255, 255, 255, 0.14);
        }
    }

    .mobile-icon {
        width: 22px;
        height: 22px;
    }
}

@include reduced-motion {
    .mobile-tool.box.message-box-enter-active,
    .mobile-tool.box.message-box-leave-active {
        transition: opacity 100ms ease;
    }

    .mobile-tool.box.message-box-enter-from,
    .mobile-tool.box.message-box-leave-to {
        transform: translate(-50%, -50%);
    }

    .mobile-home-enter-active,
    .mobile-home-leave-active,
    .fade-enter-active,
    .fade-leave-active,
    .hint-enter-active,
    .hint-leave-active {
        transition: none;
    }

    .mobile-drawer,
    .drawer-scrim {
        transition: none;
    }

    .recent-card {
        transition: none;
    }
}
</style>
