import type { AppDef } from "~/types/window"
import Winver from "./winver.vue"

export default {
    appId: 'winver',
    title: 'DispoVer',
    component: Winver,

    minWidth: 500,
    minHeight: 350,

    tool: true,
    resizeable: false
} satisfies AppDef
