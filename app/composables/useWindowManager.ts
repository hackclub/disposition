import Documentation from "~/apps/documentation.vue";
import Welcome from "~/apps/welcome.vue";
import type { WindowInstance } from "~/types/window"
import { APPS } from "~/utils/apps"
import type { DialogBoxOptions } from "~/components/dialogBox.vue";
import type { MessageBoxOptions } from "~/components/messageBox.vue";

// the taskbar sits over the bottom of the screen, and a window's title bar has to stay grabbable
const TASKBAR_HEIGHT = 37;
const TITLE_BAR_HEIGHT = 35;
const SCREEN_MARGIN = 10;

// a window never opens bigger than the screen, so nothing ends up out of frame on a small laptop.
// its minimum shrinks with it, otherwise resizing would snap it straight back to the old size
function fitToScreen(width: number, height: number, minWidth: number, minHeight: number) {
    if (!import.meta.client) return { width, height, minWidth, minHeight };

    const maxWidth = Math.max(200, window.innerWidth - SCREEN_MARGIN * 2);
    const maxHeight = Math.max(150, window.innerHeight - TASKBAR_HEIGHT - SCREEN_MARGIN * 2);
    width = Math.min(width, maxWidth);
    height = Math.min(height, maxHeight);
    return { width, height, minWidth: Math.min(minWidth, width), minHeight: Math.min(minHeight, height) };
}

// keeps enough of the title bar on screen to drag the window back
export function clampWindowPosition(posX: number, posY: number, width: number) {
    if (!import.meta.client) return { posX, posY };

    const visible = Math.min(width, 80);
    return {
        posX: Math.min(Math.max(posX, visible - width), window.innerWidth - visible),
        posY: Math.min(Math.max(posY, 0), window.innerHeight - TASKBAR_HEIGHT - TITLE_BAR_HEIGHT),
    };
}

export const useWindowManager = () => {
    const config = useRuntimeConfig();
    const windows = useState<WindowInstance[]>("wm-windows", () => []);

    // keeps z values at 1..n so they never grow without bound
    function restack(topId?: string) {
        const ordered = [...windows.value].sort((a, b) => a.z - b.z);
        const topIndex = ordered.findIndex(w => w.id === topId);
        if (topIndex !== -1) ordered.push(...ordered.splice(topIndex, 1));

        // fullscreen windows always sit above everything else
        const normal = ordered.filter(w => !w.fullscreen);
        const fullscreen = ordered.filter(w => w.fullscreen);
        [...normal, ...fullscreen].forEach((w, i) => w.z = i + 1);
    }

    function add(instance: Omit<WindowInstance, "id" | "z">) {
        const id = (Math.random() * 10000).toString();
        windows.value.push({ ...instance, id, z: 0 });
        restack(id);
    }

    function open(appId: keyof typeof APPS, props: Record<string, any> = {}) {
        const app = APPS[appId];
        if (!app) return;
        if (app.hiddenUntilLaunch && Date.now() < config.public.startDate * 1000) return;

        const { width, height, minWidth, minHeight } = fitToScreen(
            app.width ?? app.minWidth, app.height ?? app.minHeight, app.minWidth, app.minHeight);

        const centered = import.meta.client && app.posX === undefined && app.posY === undefined;

        let posX = app.posX ?? 200;
        let posY = app.posY ?? 200;

        if (centered) {
            posX = (window.innerWidth - width) / 2;
            posY = (window.innerHeight - TASKBAR_HEIGHT - height) / 2;
        }
        ({ posX, posY } = clampWindowPosition(posX, posY, width));

        add({
            appId: appId.toString(),
            title: app.title,
            minimized: false,

            width,
            height,
            minWidth,
            minHeight,

            tool: app.tool,
            resizeable: app.resizeable,
            fullscreen: app.fullscreen ?? false,
            wallpaper: app.wallpaper,

            posX,
            posY,

            props
        });
    }

    // windows that show one record (an order, a request...) get focused instead of opened twice
    function openOrFocus(appId: keyof typeof APPS, props: Record<string, any> = {}) {
        const existing = windows.value.find(w => w.appId === appId && w.props.id === props.id);
        if (!existing) return open(appId, props);
        existing.minimized = false;
        restack(existing.id);
    }

    // after the browser window gets smaller, pull every window back into frame
    function fitAllToScreen() {
        for (const w of windows.value) {
            if (w.fullscreen) continue;
            const fitted = fitToScreen(w.width, w.height, w.minWidth, w.minHeight);
            // fitted windows always fit, so slide them fully back on screen
            const posX = Math.max(0, Math.min(w.posX, window.innerWidth - fitted.width));
            const posY = Math.max(0, Math.min(w.posY, window.innerHeight - TASKBAR_HEIGHT - fitted.height));
            Object.assign(w, fitted, { posX, posY });
        }
    }

    function close(id: string) {
        windows.value = windows.value.filter(w => w.id !== id);
    }

    function focus(id: string) {
        restack(id);
    }

    function minimize(id: string) {
        windows.value.find(w => w.id === id)!.minimized = true;
    }

    function restore(id: string) {
        windows.value.find(w => w.id === id)!.minimized = false;
    }

    function resize(id: string, size: { width?: number; height?: number }) {
        const w = get(id);
        if (size.width !== undefined) w.width = Math.max(w.minWidth, size.width);
        if (size.height !== undefined) w.height = Math.max(w.minHeight, size.height);
    }

    function move(id: string, pos: { posX?: number; posY?: number }) {
        const w = get(id);
        if (pos.posX !== undefined) w.posX = pos.posX;
        if (pos.posY !== undefined) w.posY = pos.posY;
    }

    function isFocused(id: string) {
        return get(id).z === Math.max(...windows.value.map(w => w.z));
    }

    function get(id: string) {
        return windows.value.find(w => w.id === id)!;
    }

    function isTypeOpen(appId: string) {
        return windows.value.find(w => w.appId === appId);
    }

    function openBox(appId: "message_box" | "dialog_box", title: string, props: Record<string, any>) {
        const width = 360;
        const height = 160;

        add({
            appId,
            title,
            minimized: false,

            width,
            height,
            minWidth: 260,
            minHeight: 140,

            tool: true,
            resizeable: true,

            posX: import.meta.client ? (window.innerWidth - width) / 2 : 200,
            posY: import.meta.client ? (window.innerHeight - height) / 2 : 200,

            props
        });
    }

    function messageBox(title: string, message: string, options?: MessageBoxOptions) {
        openBox("message_box", title, { message, options });
    }

    function dialogBox(title: string, message: string, callback: Function, options?: DialogBoxOptions) {
        openBox("dialog_box", title, { message, callback, options });
    }

    return {
        windows: readonly(windows),
        open,
        openOrFocus,
        fitAllToScreen,
        close,
        focus,
        minimize,
        restore,
        resize,
        move,
        isFocused,
        get,
        isTypeOpen,
        messageBox,
        dialogBox
    }
}
