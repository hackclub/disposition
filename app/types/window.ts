import type { Component } from 'vue';
import type { Permission } from '~~/shared/types/auth';

export type WindowInstance = {
    id: string; // actual random id
    appId: string; // something like "welcome" or "docs"
    title: string;
    z: number;
    minimized: Boolean;

    width: number,
    height: number,
    minWidth: number,
    minHeight: number,

    posX: number,
    posY: number,

    tool: Boolean, // just like on windows, this defines if the app shows up in the taskbar and if it can be minimized.
    resizeable: Boolean,
    fullscreen?: boolean,
    wallpaper?: string,
    props: Record<string, any>
}

export type AppDef = {
    appId: string; // something like "welcome" or "docs"
    title: string;
    component: Component;

    width?: number, // defaults to minWidth
    height?: number, // defaults to minHeight
    minWidth: number,
    minHeight: number,

    posX?: number,
    posY?: number,

    tool: Boolean, // just like on windows, this defines if the app shows up in the taskbar and if it can be minimized.
    resizeable: Boolean,
    hidden?: Boolean,

    hiddenUntilSignedIn?: Boolean,
    hiddenUntilLaunch?: Boolean,
    hiddenAfterLaunch?: Boolean,
    hiddenUnlessPermissions?: Permission[], // having any one of these is enough

    fullscreen?: boolean,
    wallpaper?: string,
}