import type { AppDef } from "~/types/window"
import AdminStats from "./adminStats.vue"

export default {
    appId: 'admin_stats',
    title: 'RSVP Stats',
    component: AdminStats,

    minWidth: 380,
    minHeight: 476,

    tool: false,
    resizeable: true,
    hiddenUnlessAdmin: true
} satisfies AppDef
